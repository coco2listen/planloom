package com.planloom.goal.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.goal.model.dto.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.UpdateTaskScopeDTO;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.OutcomeConditionMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.model.dto.ConditionDTO;
import com.planloom.goal.model.dto.RouteEditDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddPrecedenceDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.MoveMilestoneDTO;
import com.planloom.goal.model.dto.RouteEditDTO.NewPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.PhaseRefDTO;
import com.planloom.goal.model.dto.RouteEditDTO.RemovePrecedenceDTO;
import com.planloom.goal.model.dto.RouteEditDTO.ReplaceMilestoneConditionsDTO;
import com.planloom.goal.model.dto.RouteEditDTO.ReplacePhaseExitConditionsDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.entity.RouteRevision;
import com.planloom.goal.model.vo.RouteChangePreviewVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.ConditionPairVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.Kind;
import com.planloom.goal.model.vo.RouteChangePreviewVO.ProposalVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.RouteEditPreviewVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.RoutePhaseVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.RouteTaskEditVO;
import com.planloom.goal.model.vo.RouteChangePreviewVO.SuccessorImpactVO;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.service.PendingChangeExecutor;
import com.planloom.task.service.TaskRouteAttributionService;
import com.planloom.task.service.TaskRouteAttributionService.PhaseAlignment;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 模拟并原子执行完整路线，原始已退休条件与其证明仍可追溯。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalRouteExecutor implements PendingChangeExecutor<GoalRouteExecutor.Route, ProposalVO> {
    private static final String PHASE = "PHASE";
    private static final String MILESTONE = "MILESTONE";
    private static final String GOAL = "GOAL";
    private static final String CONDITION = "OUTCOME_CONDITION";
    private static final Comparator<PhasePrecedence> EDGE_ORDER =
        Comparator.comparingLong(PhasePrecedence::predecessorPhaseId)
            .thenComparingLong(PhasePrecedence::successorPhaseId);
    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final OutcomeConditionMapper conditions;
    private final RoutePreviewReferences references;
    private final GoalChangeSupport support;
    private final TaskRouteAttributionService taskAttributions;
    private final GoalRouteTaskEdits taskEdits;
    private final AuditService audit;
    private final IdentifierGenerator ids;

    @Override
    public PendingChangeType type() {
        return PendingChangeType.ROUTE_CHANGE;
    }

    @Override
    public Class<Route> payloadType() {
        return Route.class;
    }

    @Override
    public ProposalVO store(ProposalVO proposal) {
        return references.references(proposal, ProposalVO::mapRefs, true);
    }

    @Override
    public List<ProposalVO> displayAll(List<ProposalVO> proposals) {
        return references.references(proposals, ProposalVO::mapRefs, false);
    }

    @Override
    public Class<ProposalVO> previewType() {
        return ProposalVO.class;
    }

    /**
     * 为新增阶段预留稳定标识，同一提议的预览、回放及实际执行使用同一标识。
     *
     * @param edits 请求中的路线编辑
     * @return 可持久化的业务参数
     */
    public Route reserve(List<RouteEditDTO> edits) {
        SortedMap<String, Long> allocated = new TreeMap<>();
        SortedMap<String, Long> taskIds = new TreeMap<>();
        for (RouteEditDTO edit : edits) {
            if (edit instanceof AddPhaseDTO add) {
                String ref = add.addPhase().clientRef();
                if (allocated.containsKey(ref)) {
                    throw GoalChangeSupport.invalidReference("新增阶段引用重复：" + ref);
                }
                allocated.put(ref, ids.nextId(ref).longValue());
            }
            if (edit instanceof AddTaskDTO add) {
                String ref = add.addTask().clientRef();
                if (taskIds.containsKey(ref)) {
                    throw GoalChangeSupport.invalidReference("新增任务引用重复：" + ref);
                }
                taskIds.put(ref, ids.nextId(ref).longValue());
            }
        }
        return new Route(edits, allocated, taskIds);
    }

    @Override
    public Prepared<ProposalVO> prepare(Long targetId, Route route, Instant now) {
        return prepare(targetId, route, now, false);
    }

    @Override
    public Prepared<ProposalVO> prepareForReview(Long targetId, Route route, Instant now, long pendingId,
        ProposalVO original) {
        return prepare(targetId, route, now, true);
    }

    private Prepared<ProposalVO> prepare(Long targetId, Route route, Instant now, boolean reviewing) {
        Goal goal = support.requireGoal(targetId);
        if (goal.status() == Goal.Status.COMPLETED) {
            throw GoalChangeSupport.goalConflict(goal);
        }
        Plan plan = new Plan(goal, route);
        plan.readEdits();
        plan.checkFinalGraph();
        GoalRouteTaskEdits.Prepared taskChanges = taskEdits.prepare(goal, route.edits(), route.taskIds(), plan.versions,
            now, reviewing);
        if (goal.status() == Goal.Status.CANCELLED && !taskChanges.previews().isEmpty()) {
            throw GoalChangeSupport.goalConflict(goal);
        }
        List<RouteEditPreviewVO> edits = route.edits().stream().filter(GoalRouteExecutor::phaseEdit)
            .map(plan::previewEdit).toList();
        List<SuccessorImpactVO> successors = plan.successors();
        List<RoutePhaseVO> resulting = plan.phases.values().stream().map(phase -> new RoutePhaseVO(phaseRef(phase),
            plan.cancelled.contains(phase.id()) ? Phase.Status.CANCELLED : phase.status(),
            plan.predecessors(phase.id()).stream().map(GoalRouteExecutor::phaseRef).toList())).toList();
        Set<Long> affectedMilestones = new HashSet<>(plan.affectedMilestones);
        plan.milestones.values().stream().filter(item -> plan.affectedPhases.contains(item.phaseId()))
            .map(Milestone::id).forEach(affectedMilestones::add);
        List<Long> affected = mapper.affectedRouteTasks(targetId, List.copyOf(plan.affectedPhases),
            List.copyOf(affectedMilestones));

        // 名称等间接展示文字不影响确认依据，最终图、条件引用及归属明细会影响。
        List<PhaseFact> phaseFacts = plan.phases.values().stream()
            .map(phase -> new PhaseFact(phase.id(), phase.status(), phase.skipConfirmedAt() != null)).toList();
        List<PhaseAlignment> alignments = plan.alignment.values().stream().flatMap(List::stream).toList();
        alignments.forEach(item -> plan.versions.put("TASK:" + item.taskId(), item.taskVersion()));
        List<RouteConditionFact> conditionFacts = plan.conditionFacts();
        List<Object> basisFacts = new ArrayList<>(List.of(route, plan.versions, phaseFacts,
            plan.edges.stream().sorted(EDGE_ORDER).toList(), conditionFacts, affected, alignments));
        Set<Long> affectedTasks = new HashSet<>(affected);
        if (!taskChanges.previews().isEmpty()) {
            basisFacts.add(taskChanges.previews().stream().map(edit -> List.of(edit.kind(), edit.task().id(),
                edit.affectedGoals().stream().map(PreviewRefVO::id).toList(),
                edit.dependentTasks().stream().map(PreviewRefVO::id).toList())).toList());
            List<List<Object>> descendantFacts = new ArrayList<>();
            for (RouteTaskEditVO edit : taskChanges.previews()) {
                affectedTasks.add(GoalChangeSupport.id(edit.task().id()));
                if (!edit.blockedDescendants().isEmpty()) {
                    List<String> descendants = edit.blockedDescendants().stream().map(PreviewRefVO::id).toList();
                    descendants.forEach(id -> affectedTasks.add(GoalChangeSupport.id(id)));
                    descendantFacts.add(List.of(edit.task().id(), descendants));
                }
            }
            if (!descendantFacts.isEmpty()) {
                basisFacts.add(descendantFacts);
            }
        }
        String basis = audit.previewBasis(type().name(), basisFacts);
        ProposalVO preview = new ProposalVO(new RouteChangePreviewVO(basis, edits, successors, resulting,
            affectedTasks.size(), taskChanges.previews()));
        return new Prepared<>(preview, plan.versions, null, null, operation -> {
            if (!edits.isEmpty()) {
                plan.apply(operation, now.toEpochMilli());
            }
            taskChanges.apply().accept(operation);
            return targetId;
        });
    }

    private static boolean phaseEdit(RouteEditDTO edit) {
        return !(edit instanceof AddTaskDTO || edit instanceof UpdateTaskScopeDTO || edit instanceof CancelTaskDTO);
    }

    private final class Plan {
        private final Goal goal;
        private final Route route;
        private final Map<Long, Phase> phases = new LinkedHashMap<>();
        private final Map<Long, Milestone> milestones;
        private final Map<Long, NewPhaseDTO> addedPhases = new LinkedHashMap<>();
        private final Set<Long> cancelled = new LinkedHashSet<>();
        private final Set<PhasePrecedence> originalEdges;
        private final Set<PhasePrecedence> edges;
        private final Set<PhasePrecedence> touchedEdges = new HashSet<>();
        private final Map<Long, List<ConditionDTO>> phaseConditions = new LinkedHashMap<>();
        private final Map<Long, List<ConditionDTO>> milestoneConditions = new LinkedHashMap<>();
        private final Map<Long, Long> milestoneMoves = new LinkedHashMap<>();
        private final Map<Long, List<PhaseAlignment>> alignment = new LinkedHashMap<>();
        private final Map<Long, List<ConditionRow>> priorConditions;
        private final Set<Long> affectedPhases = new LinkedHashSet<>();
        private final Set<Long> affectedMilestones = new LinkedHashSet<>();
        private final SortedMap<String, Long> versions = new TreeMap<>();

        private Plan(Goal goal, Route route) {
            this.goal = goal;
            this.route = route;
            mapper.phases(goal.id()).forEach(phase -> phases.put(phase.id(), phase));
            milestones =
                mapper.milestones(goal.id()).stream().collect(Collectors.toMap(Milestone::id, Function.identity()));
            originalEdges = new LinkedHashSet<>(mapper.precedences(goal.id()));
            edges = new LinkedHashSet<>(originalEdges);
            priorConditions = mapper.conditions(List.copyOf(phases.keySet()), List.copyOf(milestones.keySet())).stream()
                .collect(Collectors.groupingBy(row -> row.phaseId() == null ? row.milestoneId() : row.phaseId()));
            versions.put(GOAL + ":" + goal.id(), goal.version());
        }

        private void readEdits() {
            int order = phases.values().stream().mapToInt(Phase::displayOrder).max().orElse(-1) + 1;
            for (RouteEditDTO edit : route.edits()) {
                if (edit instanceof AddPhaseDTO add) {
                    NewPhaseDTO data = add.addPhase();
                    long id = route.phaseIds().get(data.clientRef());
                    addedPhases.put(id, data);
                    phases.put(id, new Phase(id, goal.id(), data.name(), data.description(),
                        Phase.Status.NOT_STARTED, null, null, order++, 0, 0, 0));
                    if (!data.exitConditions().isEmpty()) {
                        phaseConditions.put(id, data.exitConditions());
                    }
                }
            }
            for (RouteEditDTO edit : route.edits()) {
                switch (edit) {
                    case CancelPhaseDTO cancel:
                        cancel(cancel);
                        break;
                    case AddPrecedenceDTO add:
                        edge(addEdge(add), true);
                        break;
                    case RemovePrecedenceDTO remove:
                        edge(removeEdge(remove), false);
                        break;
                    case ReplacePhaseExitConditionsDTO replace:
                        replacePhase(replace);
                        break;
                    case ReplaceMilestoneConditionsDTO replace:
                        replaceMilestone(replace);
                        break;
                    case MoveMilestoneDTO move:
                        move(move);
                        break;
                    default:
                        break;
                }
            }
            if (cancelled.stream().anyMatch(phaseConditions::containsKey)) {
                throw GoalChangeSupport.invalidReference("同一批不能取消阶段并替换其退出条件");
            }
            phaseConditions
                .forEach((phase, conditions) -> conditions.forEach(condition -> validateCondition(phase, condition)));
            milestoneConditions.values()
                .forEach(conditions -> conditions.forEach(condition -> validateCondition(null, condition)));
        }

        private void cancel(CancelPhaseDTO edit) {
            Phase phase = phase(GoalChangeSupport.id(edit.cancelPhase().phaseId()));
            if (phase.status() == Phase.Status.COMPLETED || phase.skipConfirmedAt() != null) {
                throw GoalChangeSupport.invalidReference("不能跳过已完成或已确认跳过的阶段");
            }
            if (!cancelled.add(phase.id())) {
                throw GoalChangeSupport.invalidReference("重复取消阶段");
            }
            versions.put(PHASE + ":" + phase.id(), phase.version());
            affectedPhases.add(phase.id());
        }

        private void replacePhase(ReplacePhaseExitConditionsDTO edit) {
            Phase phase = phase(edit.replacePhaseExitConditions().phase());
            if (phase.status() == Phase.Status.COMPLETED || phase.status() == Phase.Status.CANCELLED) {
                throw GoalChangeSupport.invalidReference("已结束阶段的退出条件必须保留");
            }
            if (phaseConditions.putIfAbsent(phase.id(), edit.replacePhaseExitConditions().conditions()) != null) {
                throw GoalChangeSupport.invalidReference("重复替换阶段退出条件");
            }
            if (!addedPhases.containsKey(phase.id())) {
                versions.put(PHASE + ":" + phase.id(), phase.version());
            }
            affectedPhases.add(phase.id());
        }

        private void replaceMilestone(ReplaceMilestoneConditionsDTO edit) {
            Milestone milestone = editableMilestone(edit.replaceMilestoneConditions().milestoneId());
            if (milestoneConditions.putIfAbsent(milestone.id(),
                edit.replaceMilestoneConditions().conditions()) != null) {
                throw GoalChangeSupport.invalidReference("重复替换里程碑成果条件");
            }
        }

        private void move(MoveMilestoneDTO edit) {
            Milestone milestone = editableMilestone(edit.moveMilestone().milestoneId());
            PhaseRefDTO destination = edit.moveMilestone().phase();
            Long next = destination == null ? null : phase(destination).id();
            if (Objects.equals(milestone.phaseId(), next) || milestoneMoves.containsKey(milestone.id())) {
                throw GoalChangeSupport.invalidReference("里程碑阶段未变化或已在本批移动");
            }
            if (next != null && ended(phase(next))) {
                throw GoalChangeSupport.invalidReference("里程碑不能移入已结束的阶段");
            }
            if (conditions.exists(
                Wrappers.<OutcomeCondition>query().eq("referenced_milestone_id", milestone.id()))) {
                throw GoalChangeSupport.invalidReference("里程碑已被阶段退出条件引用，移动会破坏验收依据");
            }
            milestoneMoves.put(milestone.id(), next);
            alignment.put(milestone.id(), taskAttributions.previewMilestoneMove(milestone.id(), next));
        }

        private Milestone editableMilestone(String id) {
            Milestone milestone = milestones.get(GoalChangeSupport.id(id));
            if (milestone == null || milestone.status() == Milestone.Status.ACHIEVED
                || milestone.status() == Milestone.Status.CANCELLED) {
                throw GoalChangeSupport.invalidReference("里程碑不属于当前目标或已结束");
            }
            versions.put(MILESTONE + ":" + milestone.id(), milestone.version());
            affectedMilestones.add(milestone.id());
            return milestone;
        }

        private void validateCondition(Long phaseId, ConditionDTO condition) {
            if (condition.referencedMilestoneId() != null) {
                Milestone milestone = milestones.get(GoalChangeSupport.id(condition.referencedMilestoneId()));
                if (milestone == null || phaseId == null ||
                    !phaseId.equals(milestoneMoves.getOrDefault(milestone.id(), milestone.phaseId()))) {
                    throw GoalChangeSupport.invalidReference("只有阶段退出条件可以引用本阶段的里程碑");
                }
            }
        }

        private Phase phase(PhaseRefDTO ref) {
            Long id =
                ref.phaseId() == null ? route.phaseIds().get(ref.clientRef()) : GoalChangeSupport.id(ref.phaseId());
            return phase(id);
        }

        private Phase phase(Long id) {
            Phase phase = phases.get(id);
            if (phase == null) {
                throw GoalChangeSupport.invalidReference("阶段引用不属于本目标或本批编辑");
            }
            return phase;
        }

        private PhasePrecedence addEdge(AddPrecedenceDTO edit) {
            return new PhasePrecedence(goal.id(), phase(edit.addPrecedence().predecessor()).id(),
                phase(edit.addPrecedence().successor()).id());
        }

        private PhasePrecedence removeEdge(RemovePrecedenceDTO edit) {
            return new PhasePrecedence(goal.id(),
                phase(GoalChangeSupport.id(edit.removePrecedence().predecessorPhaseId())).id(),
                phase(GoalChangeSupport.id(edit.removePrecedence().successorPhaseId())).id());
        }

        private void edge(PhasePrecedence edge, boolean add) {
            if (!touchedEdges.add(edge) || !(add ? edges.add(edge) : edges.remove(edge))) {
                throw GoalChangeSupport.invalidReference("阶段关系编辑重复、冲突或没有实际变化");
            }
            affectedPhases.add(edge.predecessorPhaseId());
            affectedPhases.add(edge.successorPhaseId());
        }

        private void checkFinalGraph() {
            if (milestoneMoves.values().stream().filter(Objects::nonNull).anyMatch(cancelled::contains)) {
                throw GoalChangeSupport.invalidReference("同一批不能取消阶段并将里程碑移入该阶段");
            }
            String cycle = edges.isEmpty() ? null : mapper.findPrecedenceCycle(goal.id(),
                touchedEdges.stream().filter(edge -> !originalEdges.contains(edge)).toList(),
                touchedEdges.stream().filter(originalEdges::contains).toList());
            if (cycle != null) {
                throw PhaseGraphService.cycleError(cycle);
            }
            for (PhasePrecedence edge : edges) {
                Phase successor = phase(edge.successorPhaseId());
                boolean started =
                    successor.status() == Phase.Status.IN_PROGRESS || successor.status() == Phase.Status.COMPLETED;
                if (started && !originalEdges.contains(edge) && !satisfied(phase(edge.predecessorPhaseId()))) {
                    throw GoalChangeSupport.invalidReference("不能为已开始的阶段新增未满足的前驱");
                }
            }
        }

        private List<RouteConditionFact> conditionFacts() {
            List<Long> ids = new ArrayList<>(phaseConditions.keySet());
            ids.addAll(milestoneConditions.keySet());
            return ids.stream().flatMap(id -> old(id).stream().map(row -> {
                versions.put(CONDITION + ":" + row.id(), row.version());
                return new RouteConditionFact(row.id(), row.content(), row.referencedMilestoneId(), row.evidenceId());
            })).toList();
        }

        private List<Phase> predecessors(long phaseId) {
            return edges.stream().filter(edge -> edge.successorPhaseId() == phaseId).sorted(EDGE_ORDER)
                .map(edge -> phase(edge.predecessorPhaseId())).toList();
        }

        private boolean satisfied(Phase phase) {
            return phase.status() == Phase.Status.COMPLETED || phase.skipConfirmedAt() != null
                || cancelled.contains(phase.id());
        }

        private List<SuccessorImpactVO> successors() {
            List<Long> candidates = edges.stream().filter(edge -> cancelled.contains(edge.predecessorPhaseId()))
                .map(PhasePrecedence::successorPhaseId).distinct().sorted().toList();
            return candidates.stream().map(id -> {
                List<Phase> predecessors = predecessors(id);
                return new SuccessorImpactVO(phaseRef(phase(id)),
                    predecessors.stream().filter(p -> cancelled.contains(p.id())).map(GoalRouteExecutor::phaseRef)
                        .toList(),
                    predecessors.stream().filter(p -> !satisfied(p)).map(GoalRouteExecutor::phaseRef).toList());
            }).toList();
        }

        private RouteEditPreviewVO previewEdit(RouteEditDTO edit) {
            return switch (edit) {
                case AddPhaseDTO add -> {
                    Phase phase = phase(route.phaseIds().get(add.addPhase().clientRef()));
                    yield new RouteEditPreviewVO(Kind.ADD_PHASE, null, null, null, null, phase.name(), null, null,
                        List.of(), conditions(add.addPhase().exitConditions()));
                }
                case CancelPhaseDTO cancel -> new RouteEditPreviewVO(Kind.CANCEL_PHASE,
                    phaseRef(phase(GoalChangeSupport.id(cancel.cancelPhase().phaseId()))), null, null, null, null,
                    null, null, List.of(), List.of());
                case AddPrecedenceDTO add -> edgePreview(Kind.ADD_PRECEDENCE, addEdge(add));
                case RemovePrecedenceDTO remove -> edgePreview(Kind.REMOVE_PRECEDENCE, removeEdge(remove));
                case ReplacePhaseExitConditionsDTO replace -> {
                    Phase phase = phase(replace.replacePhaseExitConditions().phase());
                    yield new RouteEditPreviewVO(Kind.REPLACE_PHASE_EXIT_CONDITIONS, phaseRef(phase), null,
                        null, null, null, null, null, oldPreview(phase.id()),
                        conditions(replace.replacePhaseExitConditions().conditions()));
                }
                case ReplaceMilestoneConditionsDTO replace -> {
                    Milestone milestone =
                        milestones.get(GoalChangeSupport.id(replace.replaceMilestoneConditions().milestoneId()));
                    yield new RouteEditPreviewVO(Kind.REPLACE_MILESTONE_CONDITIONS, null, milestoneRef(milestone),
                        null, null, null, null, null, oldPreview(milestone.id()),
                        conditions(replace.replaceMilestoneConditions().conditions()));
                }
                case AddTaskDTO ignored -> throw new IllegalArgumentException("任务编辑有独立预览");
                case UpdateTaskScopeDTO ignored -> throw new IllegalArgumentException("任务编辑有独立预览");
                case CancelTaskDTO ignored -> throw new IllegalArgumentException("任务编辑有独立预览");
                case MoveMilestoneDTO move -> {
                    Milestone milestone = milestones.get(GoalChangeSupport.id(move.moveMilestone().milestoneId()));
                    yield new RouteEditPreviewVO(Kind.MOVE_MILESTONE, null, milestoneRef(milestone), null, null, null,
                        phaseRef(phases.get(milestone.phaseId())),
                        phaseRef(phases.get(milestoneMoves.get(milestone.id()))),
                        List.of(), List.of());
                }
            };
        }

        private RouteEditPreviewVO edgePreview(Kind kind, PhasePrecedence edge) {
            return new RouteEditPreviewVO(kind, null, null, phaseRef(phase(edge.predecessorPhaseId())),
                phaseRef(phase(edge.successorPhaseId())), null, null, null, List.of(), List.of());
        }

        private List<ConditionPairVO> oldPreview(long id) {
            return old(id).stream().map(row -> new ConditionPairVO(row.content(),
                row.referencedMilestoneId() == null ? null : milestoneRef(milestones.get(row.referencedMilestoneId()))))
                .toList();
        }

        private List<ConditionRow> old(long id) {
            return priorConditions.getOrDefault(id, List.of());
        }

        private List<ConditionPairVO> conditions(List<ConditionDTO> conditions) {
            return conditions.stream().map(condition -> new ConditionPairVO(condition.content(),
                condition.referencedMilestoneId() == null ? null
                    : milestoneRef(milestones.get(GoalChangeSupport.id(condition.referencedMilestoneId())))))
                .toList();
        }

        private void apply(long operation, long time) {
            for (long id : addedPhases.keySet()) {
                Phase phase = phase(id);
                phaseRows.insert(new Phase(id, goal.id(), phase.name(), phase.description(), phase.status(),
                    null, null, phase.displayOrder(), 0, time, time));
                audit.revision(operation, PHASE, id, 0, "name", null, phase.name());
                if (phase.description() != null) {
                    audit.revision(operation, PHASE, id, 0, "description", null, phase.description());
                }
                audit.revision(operation, PHASE, id, 0, "status", null, phase.status());
            }
            cancelled.forEach(id -> support.setPhaseStatus(phase(id), Phase.Status.CANCELLED, true, operation, time));
            originalEdges.stream().filter(edge -> !edges.contains(edge)).forEach(mapper::deletePrecedence);
            edges.stream().filter(edge -> !originalEdges.contains(edge)).forEach(mapper::insertPrecedence);
            for (long id : milestoneMoves.keySet()) {
                Milestone milestone = milestones.get(id);
                Long next = milestoneMoves.get(id);
                mapper
                    .updateMilestonePhase(new Milestone(id, goal.id(), next, milestone.name(), milestone.description(),
                        milestone.expectedDate(), milestone.status(), milestone.achievedAt(), milestone.version() + 1,
                        milestone.createdAt(), time));
                audit.revision(operation, MILESTONE, id, milestone.version() + 1, "phase",
                    stringId(milestone.phaseId()), stringId(next));
                taskAttributions.applyMilestoneMove(alignment.get(id), operation, time);
            }
            phaseConditions.forEach((id, conditions) -> {
                Phase phase = phase(id);
                boolean added = addedPhases.containsKey(id);
                long version = added ? 0 : phase.version() + 1;
                if (!added) {
                    mapper.updatePhaseInfo(new Phase(id, goal.id(), phase.name(), phase.description(), phase.status(),
                        phase.completedAt(), phase.skipConfirmedAt(), phase.displayOrder(), version, phase.createdAt(),
                        time));
                }
                reviseConditions(operation, id, null, conditions, version, time);
            });
            milestoneConditions.forEach((id, conditions) -> {
                Milestone milestone = milestones.get(id);
                boolean moved = milestoneMoves.containsKey(id);
                long version = milestone.version() + 1;
                if (!moved) {
                    mapper.updateMilestoneInfo(new Milestone(id, goal.id(), milestone.phaseId(), milestone.name(),
                        milestone.description(), milestone.expectedDate(), milestone.status(), milestone.achievedAt(),
                        version, milestone.createdAt(), time));
                }
                reviseConditions(operation, null, id, conditions, version, time);
            });

            mapper.updateRouteVersion(goal.id(), goal.version() + 1, time);
            List<Long> original = phases.keySet().stream().filter(id -> !addedPhases.containsKey(id)).toList();
            audit.revision(operation, GOAL, goal.id(), goal.version() + 1, "route",
                routeRevision(original, originalEdges), routeRevision(List.copyOf(phases.keySet()), edges));
        }

        private void reviseConditions(long operation, Long phaseId, Long milestoneId, List<ConditionDTO> conditions,
            long version, long time) {
            long owner = phaseId == null ? milestoneId : phaseId;
            List<ConditionRow> old = old(owner);
            for (ConditionRow row : old) {
                mapper.retireCondition(row.id(), time);
                audit.revision(operation, CONDITION, row.id(), row.version() + 1, "retired", false, true);
            }
            List<String> added = new ArrayList<>();
            int order = 0;
            for (ConditionDTO condition : conditions) {
                long id = ids.nextId(condition).longValue();
                Long referenced = condition.referencedMilestoneId() == null ? null
                    : GoalChangeSupport.id(condition.referencedMilestoneId());
                GoalRouteExecutor.this.conditions
                    .insert(new OutcomeCondition(id, milestoneId, phaseId, condition.content(), referenced,
                        order++, 0, time, time));
                audit.revision(operation, CONDITION, id, 0, "content", null, condition.content());
                if (referenced != null) {
                    audit.revision(operation, CONDITION, id, 0, "referencedMilestone", null, referenced.toString());
                }
                added.add(Long.toString(id));
            }
            audit.revision(operation, phaseId == null ? MILESTONE : PHASE, owner, version,
                phaseId == null ? "conditions" : "exitConditions",
                old.stream().map(row -> Long.toString(row.id())).toList(), added);
        }
    }

    private static RouteRevision routeRevision(List<Long> phases, Set<PhasePrecedence> precedences) {
        return RouteRevision.fromIds(phases, precedences.stream().sorted(EDGE_ORDER).toList());
    }

    private static String stringId(Long id) {
        return id == null ? null : id.toString();
    }

    private static boolean ended(Phase phase) {
        return phase.status() == Phase.Status.CANCELLED || phase.status() == Phase.Status.COMPLETED;
    }

    private static PreviewRefVO phaseRef(Phase phase) {
        return phase == null ? null : GoalChangeSupport.ref(RefTargetType.PHASE, phase.id(), phase.name());
    }

    private static PreviewRefVO milestoneRef(Milestone milestone) {
        return GoalChangeSupport.ref(RefTargetType.MILESTONE, milestone.id(), milestone.name());
    }

    /**
     * 原始编辑顺序及预先分配的阶段标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Route(List<RouteEditDTO> edits, Map<String, Long> phaseIds,
        @JsonInclude(JsonInclude.Include.NON_EMPTY) @JsonSetter(nulls = Nulls.SET) Map<String, Long> taskIds) {
        public Route {
            taskIds = taskIds == null ? Map.of() : taskIds;
        }
    }

    private record PhaseFact(long id, Phase.Status status, boolean skipped) {
    }

    private record RouteConditionFact(long id, String content, Long referencedMilestone, Long evidence) {
    }
}
