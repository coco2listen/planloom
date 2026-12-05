package com.planloom.decision.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.patch.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.GraphViolation;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.decision.mapper.DecisionMapper;
import com.planloom.decision.mapper.DecisionMapper.DependencyRow;
import com.planloom.decision.mapper.DecisionMapper.Link;
import com.planloom.decision.mapper.DecisionMapper.LinkRow;
import com.planloom.decision.model.dto.CreateDecisionDTO;
import com.planloom.decision.model.dto.DecisionLinkDTO;
import com.planloom.decision.model.dto.UpdateDecisionDTO;
import com.planloom.decision.model.entity.Decision;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionDependencyVO;
import com.planloom.decision.model.vo.DecisionLinkVO;
import com.planloom.decision.model.vo.DecisionListVO;
import com.planloom.decision.model.vo.DecisionStatusCountsVO;
import com.planloom.decision.model.vo.DecisionVO;
import com.planloom.decision.service.DecisionService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import tools.jackson.databind.ObjectMapper;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在同一写事务中验证决策引用与最终依赖图，记录字段修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class DecisionServiceImpl implements DecisionService {
    /** 关联集合的逻辑字段名。 */
    private static final String LINKS = "links";
    /** 依赖集合的逻辑字段名。 */
    private static final String DEPENDS_ON = "dependsOn";
    /** 关联集合规范顺序与读取时一致。 */
    private static final Comparator<Link> LINK_ORDER = Comparator
        .comparing((Link link) -> link.type().name()).thenComparingLong(Link::id);

    private final DecisionMapper mapper;
    private final ObjectMapper json;
    private final IdentifierGenerator identifiers;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public DecisionListVO list(List<DecisionStatus> statuses, LinkTargetType type, Long id) {
        List<DecisionVO> items = assemble(mapper.list(statuses, type, id));
        Map<DecisionStatus, Long> counts = items.stream()
            .collect(Collectors.groupingBy(DecisionVO::status, Collectors.counting()));
        return new DecisionListVO(items, items.size(), new DecisionStatusCountsVO(
            counts.getOrDefault(DecisionStatus.PENDING, 0L), counts.getOrDefault(DecisionStatus.CONFIRMED, 0L),
            counts.getOrDefault(DecisionStatus.SKIPPED, 0L)));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public DecisionVO create(CreateDecisionDTO input) {
        long id = identifiers.nextId(input).longValue();
        Instant now = clock.instant();
        List<Link> links = links(input.links());
        List<Long> dependencies = dependencies(input.dependsOnDecisionIds());
        requireConclusion(input.status(), input.conclusion());
        validateLinks(links);
        validateDependencies(id, dependencies);

        mapper.insert(new Decision(id, input.question(), input.conclusion(), input.status(), 0,
            now.toEpochMilli(), now.toEpochMilli()));
        replaceLinks(id, links);
        replaceDependencies(id, dependencies);

        return read(id);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public DecisionVO update(long id, UpdateDecisionDTO input) {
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
            long version = current.version() + 1;
            mapper.update(Wrappers.<Decision>update().eq("id", id).set("question", question)
                .set("conclusion", conclusion).set("status", status.name()).set("version", version)
                .set("updated_at", now.toEpochMilli()));
            if (fields.changed(LINKS)) {
                replaceLinks(id, links);
            }
            if (fields.changed(DEPENDS_ON)) {
                validateDependencies(id, dependencies);
                replaceDependencies(id, dependencies);
            }
        }
        return read(id);
    }

    @Override
    public Map<DeletedTarget, List<Long>> linkedDecisions(Collection<DeletedTarget> targets) {
        return mapper.linkedTargets(json.writeValueAsString(targets)).stream()
            .collect(Collectors.groupingBy(row -> new DeletedTarget(row.targetType(), row.targetId()),
                Collectors.mapping(LinkRow::decisionId, Collectors.toList())));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void unlinkDeletedTarget(LinkTargetType type, long id, Instant now) {
        unlinkDeletedTargets(Set.of(new DeletedTarget(type, id)), now);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void unlinkDeletedTargets(Set<DeletedTarget> targets, Instant now) {
        List<Long> decisions = linkedDecisions(targets).values().stream().flatMap(List::stream)
            .distinct().sorted().toList();
        if (decisions.isEmpty()) {
            return;
        }
        Set<Link> removed = targets.stream().map(target -> new Link(target.type(), target.id()))
            .collect(Collectors.toUnmodifiableSet());
        Map<Long, List<Link>> all = mapper.links(ids(decisions)).stream().collect(Collectors.groupingBy(
            LinkRow::decisionId, Collectors.mapping(LinkRow::key, Collectors.toList())));
        mapper.deleteTargetLinks(json.writeValueAsString(targets));
        for (Decision decision : mapper.selectByIds(decisions)) {
            List<Link> before = all.get(decision.id());
            List<Link> after = before.stream().filter(link -> !removed.contains(link)).toList();
            long version = decision.version() + 1;
            mapper.update(Wrappers.<Decision>update().eq("id", decision.id())
                .set("version", version).set("updated_at", now.toEpochMilli()));
        }
    }

    private List<Link> editLinks(long id, List<DecisionLinkDTO> input, FieldEdits fields) {
        if (input == null) {
            return List.of();
        }
        List<Link> before = mapper.links(ids(List.of(id))).stream().map(LinkRow::key).toList();
        List<Link> after = links(input);
        validateLinks(after);
        return submitLinks(fields, before, after);
    }

    private List<Long> editDependencies(long id, List<String> input, FieldEdits fields) {
        if (input == null) {
            return List.of();
        }
        List<Long> before = mapper.dependencies(ids(List.of(id))).stream().map(DependencyRow::id).toList();
        return submitDependencies(fields, before, dependencies(input));
    }

    private List<Link> submitLinks(FieldEdits fields, List<Link> before, List<Link> after) {
        return fields.submitNullable(LINKS, before, JsonNullable.of(after));
    }

    private List<Long> submitDependencies(FieldEdits fields, List<Long> before, List<Long> after) {
        return fields.submitNullable(DEPENDS_ON, before, JsonNullable.of(after));
    }

    private static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, name == null);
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
        String cycle = mapper.cycle(id, ids(dependencies));
        if (cycle != null) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID,
                "决策依赖形成环", problem -> problem.setGraphViolation(
                    new GraphViolation(GraphViolation.Relation.DECISION_DEPENDENCY, GraphViolation.Kind.CYCLE,
                        Arrays.asList(cycle.split(",")))));
        }
        if (referencedDecisions(dependencies).size() != dependencies.size()) {
            throw referenceInvalid("前置决策不存在");
        }
    }

    private List<Decision> referencedDecisions(List<Long> dependencies) {
        return dependencies.isEmpty() ? List.of() : mapper.selectByIds(dependencies);
    }

    private void replaceLinks(long id, List<Link> links) {
        mapper.deleteLinks(id);
        if (!links.isEmpty()) {
            mapper.insertLinks(id, links);
        }
    }

    private void replaceDependencies(long id, List<Long> dependencies) {
        mapper.deleteDependencies(id);
        if (!dependencies.isEmpty()) {
            mapper.insertDependencies(id, ids(dependencies));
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
        String decisionIds = ids(decisions.stream().map(Decision::id).toList());
        List<LinkRow> links = mapper.links(decisionIds);
        Map<Link, String> names = names(links.stream().map(LinkRow::key).distinct().toList());
        Map<Long, List<DecisionLinkVO>> resolved = HashMap.newHashMap(decisions.size());
        for (LinkRow link : links) {
            String name = names.get(link.key());
            if (name != null) {
                resolved.computeIfAbsent(link.decisionId(), ignored -> new ArrayList<>())
                    .add(new DecisionLinkVO(link.targetType(), Long.toString(link.targetId()), name));
            }
        }
        Map<Long, List<DecisionDependencyVO>> dependencies = mapper.dependencies(decisionIds).stream().collect(
            Collectors.groupingBy(DependencyRow::decisionId, Collectors.mapping(
                row -> new DecisionDependencyVO(Long.toString(row.id()), row.question(), row.status()),
                Collectors.toList())));
        return decisions.stream().map(decision -> new DecisionVO(Long.toString(decision.id()), decision.version(),
            decision.question(), decision.conclusion(), decision.status(),
            resolved.getOrDefault(decision.id(), List.of()),
            dependencies.getOrDefault(decision.id(), List.of()),
            Instant.ofEpochMilli(decision.updatedAt()).atOffset(ZoneOffset.UTC))).toList();
    }

    private Map<Link, String> names(List<Link> links) {
        Map<LinkTargetType, List<Long>> byType = links.stream().collect(Collectors.groupingBy(Link::type,
            () -> new EnumMap<>(LinkTargetType.class), Collectors.mapping(Link::id, Collectors.toList())));
        Map<Link, String> names = HashMap.newHashMap(links.size());
        byType.forEach((type, ids) -> mapper.linkNames(type, ids(ids))
            .forEach(row -> names.put(new Link(type, row.id()), row.name())));
        return names;
    }

    private static List<Link> links(List<DecisionLinkDTO> links) {
        return links == null ? List.of() : links.stream()
            .map(link -> new Link(link.targetType(), referenceId(link.targetId())))
            .distinct().sorted(LINK_ORDER).toList();
    }

    private static List<Long> dependencies(List<String> ids) {
        return ids == null ? List.of() : ids.stream()
            .map(DecisionServiceImpl::referenceId).distinct().sorted().toList();
    }

    private static String ids(List<Long> ids) {
        return ids.toString();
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
}
