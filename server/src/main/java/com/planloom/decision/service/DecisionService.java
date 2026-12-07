package com.planloom.decision.service;

import cn.hutool.core.collection.ListUtil;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.DependencyGraph;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.patch.FieldEdits;
import com.planloom.decision.mapper.DecisionMapper;
import com.planloom.decision.mapper.DecisionMapper.DependencyEdge;
import com.planloom.decision.mapper.DecisionMapper.DependencyRow;
import com.planloom.decision.mapper.DecisionMapper.Link;
import com.planloom.decision.mapper.DecisionMapper.LinkRow;
import com.planloom.decision.model.dto.DecisionRequestDTO.CreateDecisionDTO;
import com.planloom.decision.model.dto.DecisionRequestDTO.DecisionLinkDTO;
import com.planloom.decision.model.dto.DecisionRequestDTO.UpdateDecisionDTO;
import com.planloom.decision.model.entity.Decision;
import com.planloom.decision.model.enums.DecisionEnums.DecisionStatus;
import com.planloom.decision.model.enums.DecisionEnums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionDependencyVO;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionLinkVO;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionListVO;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionStatusCountsVO;
import com.planloom.decision.model.vo.DecisionResponseVO.DecisionVO;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DecisionService {
    private static final int BATCH_SIZE = 400;
    private static final String LINKS = "links";
    private static final String DEPENDS_ON = "dependsOn";
    private static final Comparator<Link> LINK_ORDER = Comparator
        .comparing((Link link) -> link.type().name()).thenComparingLong(Link::id);

    private final DecisionMapper mapper;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Transactional(readOnly = true)
    public DecisionListVO list(List<DecisionStatus> statuses, LinkTargetType type, Long id) {
        List<DecisionVO> items = assemble(mapper.list(statuses, type, id));
        Map<DecisionStatus, Long> counts = items.stream()
            .collect(Collectors.groupingBy(DecisionVO::status, Collectors.counting()));
        return new DecisionListVO(items, items.size(), new DecisionStatusCountsVO(
            counts.getOrDefault(DecisionStatus.PENDING, 0L), counts.getOrDefault(DecisionStatus.CONFIRMED, 0L),
            counts.getOrDefault(DecisionStatus.SKIPPED, 0L)));
    }

    @Transactional(rollbackFor = Exception.class)
    public DecisionVO create(CreateDecisionDTO input) {
        long id = identifiers.nextId(input).longValue();
        Instant now = clock.instant();
        List<Link> links = links(input.links());
        List<Long> dependencies = dependencies(input.dependsOnDecisionIds());
        requireConclusion(input.status(), input.conclusion());
        mapper.insert(new Decision(id, input.question(), input.conclusion(), input.status(),
            now.toEpochMilli(), now.toEpochMilli()));
        validateLinks(links);
        validateDependencies(id, dependencies);
        replaceLinks(id, links);
        replaceDependencies(id, dependencies);

        return read(id);
    }

    @Transactional(rollbackFor = Exception.class)
    public DecisionVO update(long id, UpdateDecisionDTO input) {
        mapper.acquireWriteLock(id);
        Decision current = requireDecision(id);
        FieldEdits fields = new FieldEdits();
        String question = fields.submit("question", current.question(), input.question());
        String conclusion = fields.submitNullable("conclusion", current.conclusion(), input.conclusion());
        DecisionStatus status = fields.submit("status", current.status(), input.status());
        List<Link> links = editLinks(id, input.links(), fields);
        List<Long> dependencies = editDependencies(id, input.dependsOnDecisionIds(), fields);
        fields.requireSubmitted();
        requireConclusion(status, conclusion);

        Instant now = clock.instant();
        if (fields.changed()) {
            if (fields.changed(DEPENDS_ON)) {
                validateDependencies(id, dependencies);
            }
            mapper.update(Wrappers.<Decision>update().eq("id", id).set("question", question)
                .set("conclusion", conclusion).set("status", status.name()).set("updated_at", now.toEpochMilli()));
            if (fields.changed(LINKS)) {
                replaceLinks(id, links);
            }
            if (fields.changed(DEPENDS_ON)) {
                replaceDependencies(id, dependencies);
            }
        }
        return read(id);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void unlinkDeletedTarget(LinkTargetType type, long id) {
        unlinkDeletedTargets(Set.of(new DeletedTarget(type, id)));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void unlinkDeletedTargets(Set<DeletedTarget> targets) {
        Map<LinkTargetType, List<Long>> byType = targets.stream().collect(Collectors.groupingBy(DeletedTarget::type,
            Collectors.mapping(DeletedTarget::id, Collectors.toList())));
        Set<Long> affected = new HashSet<>();
        byType.forEach((type, ids) -> {
            for (List<Long> batch : ListUtil.partition(ids, BATCH_SIZE)) {
                mapper.linkedTargets(type, batch).forEach(row -> affected.add(row.decisionId()));
                mapper.deleteTargetLinks(type, batch);
            }
        });
        long time = clock.instant().toEpochMilli();
        for (List<Long> batch : ListUtil.partition(new ArrayList<>(affected), BATCH_SIZE)) {
            mapper.update(Wrappers.<Decision>update().in("id", batch).set("updated_at", time));
        }
    }

    private List<Link> editLinks(long id, List<DecisionLinkDTO> input, FieldEdits fields) {
        if (input == null) {
            return List.of();
        }
        List<Link> before = mapper.links(List.of(id)).stream().map(LinkRow::key).toList();
        List<Link> after = links(input);
        validateLinks(after);
        return fields.submitNullable(LINKS, before, JsonNullable.of(after));
    }

    private List<Long> editDependencies(long id, List<String> input, FieldEdits fields) {
        if (input == null) {
            return List.of();
        }
        List<Long> before = mapper.dependencies(List.of(id)).stream().map(DependencyRow::id).toList();
        return fields.submitNullable(DEPENDS_ON, before, JsonNullable.of(dependencies(input)));
    }

    private void validateLinks(List<Link> links) {
        if (names(links).size() != links.size()) {
            throw referenceInvalid("关联对象不存在");
        }
    }

    private void validateDependencies(long id, List<Long> dependencies) {
        if (dependencies.isEmpty()) {
            return;
        }
        if (dependencies.contains(id)) {
            throw cycleViolation(List.of(id, id));
        }
        for (List<Long> batch : ListUtil.partition(dependencies, BATCH_SIZE)) {
            if (mapper.selectByIds(batch).size() != batch.size()) {
                throw referenceInvalid("前置决策不存在");
            }
        }

        Map<Long, List<Long>> outgoing = mapper.dependencyEdges().stream()
            .collect(Collectors.groupingBy(DependencyEdge::decisionId,
                Collectors.mapping(DependencyEdge::dependsOnDecisionId, Collectors.toList())));
        outgoing.put(id, dependencies);
        DependencyGraph<Long> graph = new DependencyGraph<>(outgoing);
        for (Long dependency : dependencies) {
            Optional<List<Long>> returnPath = graph.path(dependency, id);
            if (returnPath.isPresent()) {
                List<Long> cycle = new ArrayList<>();
                cycle.add(id);
                cycle.addAll(returnPath.get());
                throw cycleViolation(cycle);
            }
        }
    }

    private static BusinessException cycleViolation(List<Long> cycle) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
            "决策依赖形成环", problem -> problem.setGraphViolation(
                new GraphViolation(GraphViolation.Relation.DECISION_DEPENDENCY, GraphViolation.Kind.CYCLE,
                    cycle.stream().map(String::valueOf).toList())));
    }

    private void replaceLinks(long id, List<Link> links) {
        mapper.deleteLinks(id);
        for (List<Link> batch : ListUtil.partition(links, BATCH_SIZE)) {
            mapper.insertLinks(id, batch);
        }
    }

    private void replaceDependencies(long id, List<Long> dependencies) {
        mapper.deleteDependencies(id);
        for (List<Long> batch : ListUtil.partition(dependencies, BATCH_SIZE)) {
            mapper.insertDependencies(id, batch);
        }
    }

    private DecisionVO read(long id) {
        return assemble(List.of(requireDecision(id))).getFirst();
    }

    private Decision requireDecision(long id) {
        Decision decision = mapper.selectById(id);
        if (decision == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "决策不存在");
        }
        return decision;
    }

    private List<DecisionVO> assemble(List<Decision> decisions) {
        if (decisions.isEmpty()) {
            return List.of();
        }
        List<Long> decisionIds = decisions.stream().map(Decision::id).toList();
        List<List<Long>> batches = ListUtil.partition(decisionIds, BATCH_SIZE);
        List<LinkRow> links = batches.stream().flatMap(batch -> mapper.links(batch).stream()).toList();
        Map<Link, String> names = names(links.stream().map(LinkRow::key).distinct().toList());
        Map<Long, List<DecisionLinkVO>> resolved = HashMap.newHashMap(decisions.size());
        for (LinkRow link : links) {
            String name = names.get(link.key());
            if (name != null) {
                resolved.computeIfAbsent(link.decisionId(), ignored -> new ArrayList<>())
                    .add(new DecisionLinkVO(link.targetType(), Long.toString(link.targetId()), name));
            }
        }
        Map<Long, List<DecisionDependencyVO>> dependencies = batches.stream()
            .flatMap(batch -> mapper.dependencies(batch).stream()).collect(
                Collectors.groupingBy(DependencyRow::decisionId, Collectors.mapping(
                    row -> new DecisionDependencyVO(Long.toString(row.id()), row.question(), row.status()),
                    Collectors.toList())));
        return decisions.stream().map(decision -> new DecisionVO(Long.toString(decision.id()),
            decision.question(), decision.conclusion(), decision.status(),
            resolved.getOrDefault(decision.id(), List.of()),
            dependencies.getOrDefault(decision.id(), List.of()),
            Instant.ofEpochMilli(decision.updatedAt()).atOffset(ZoneOffset.UTC))).toList();
    }

    private Map<Link, String> names(List<Link> links) {
        Map<LinkTargetType, List<Long>> byType = links.stream().collect(Collectors.groupingBy(Link::type,
            () -> new EnumMap<>(LinkTargetType.class), Collectors.mapping(Link::id, Collectors.toList())));
        Map<Link, String> names = HashMap.newHashMap(links.size());
        byType.forEach((type, ids) -> {
            for (List<Long> batch : ListUtil.partition(ids, BATCH_SIZE)) {
                mapper.linkNames(type, batch).forEach(row -> names.put(new Link(type, row.id()), row.name()));
            }
        });
        return names;
    }

    private static List<Link> links(List<DecisionLinkDTO> links) {
        return links == null ? List.of() : links.stream()
            .map(link -> new Link(link.targetType(), referenceId(link.targetId())))
            .distinct().sorted(LINK_ORDER).toList();
    }

    private static List<Long> dependencies(List<String> ids) {
        return ids == null ? List.of() : ids.stream()
            .map(DecisionService::referenceId).distinct().sorted().toList();
    }

    private static long referenceId(String raw) {
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException invalid) {
            throw referenceInvalid("关联标识超出有效范围");
        }
    }

    private static void requireConclusion(DecisionStatus status, String conclusion) {
        boolean missingConclusion = conclusion == null || conclusion.isBlank();
        if (status == DecisionStatus.CONFIRMED && missingConclusion) {
            String message = "已确认的决策需要填写结论";
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, message,
                problem -> problem.setFieldErrors(List.of(new FieldError("conclusion", message))));
        }
    }

    private static BusinessException referenceInvalid(String message) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, message);
    }

    public record DeletedTarget(LinkTargetType type, long id) {
    }
}
