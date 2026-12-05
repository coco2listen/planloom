package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.goal.model.dto.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.UpdateTaskScopeDTO;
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
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalRouteTaskEdits;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.task.service.TaskRouteAttributionService.PhaseAlignment;
import com.planloom.task.service.TaskRouteAttributionService;
import java.time.Instant;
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

@Service
@RequiredArgsConstructor
public class GoalRouteServiceImpl {
    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final OutcomeConditionMapper conditions;
    private final GoalChangeSupport support;
    private final TaskRouteAttributionService taskAttributions;
    private final GoalRouteTaskEdits taskEdits;
    private final IdentifierGenerator ids;

    private Route reserve(List<RouteEditDTO> edits) {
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

    public void apply(long targetId, List<RouteEditDTO> edits, Instant now) {
        Goal goal = support.requireGoal(targetId);
        if (goal.status() == Goal.Status.COMPLETED) {
            throw GoalChangeSupport.goalConflict(goal);
        }
        Route route = reserve(edits);
        Plan plan = new Plan(goal, route);
        plan.readEdits();
        plan.checkFinalGraph();
        Runnable taskChanges = taskEdits.prepare(goal, route.edits(), route.taskIds(), now);
        if (edits.stream().anyMatch(GoalRouteServiceImpl::phaseEdit)) {
            plan.apply(now.toEpochMilli());
        }
        taskChanges.run();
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

        }

        private void replacePhase(ReplacePhaseExitConditionsDTO edit) {
            Phase phase = phase(edit.replacePhaseExitConditions().phase());
            if (phase.status() == Phase.Status.COMPLETED || phase.status() == Phase.Status.CANCELLED) {
                throw GoalChangeSupport.invalidReference("已结束阶段的退出条件必须保留");
            }
            if (phaseConditions.putIfAbsent(phase.id(), edit.replacePhaseExitConditions().conditions()) != null) {
                throw GoalChangeSupport.invalidReference("重复替换阶段退出条件");
            }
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

        private boolean satisfied(Phase phase) {
            return phase.status() == Phase.Status.COMPLETED || phase.skipConfirmedAt() != null
                || cancelled.contains(phase.id());
        }

        private List<ConditionRow> old(long id) {
            return priorConditions.getOrDefault(id, List.of());
        }

        private void apply(long time) {
            for (long id : addedPhases.keySet()) {
                Phase phase = phase(id);
                phaseRows.insert(new Phase(id, goal.id(), phase.name(), phase.description(), phase.status(),
                    null, null, phase.displayOrder(), 0, time, time));

            }
            cancelled.forEach(id -> support.setPhaseStatus(phase(id), Phase.Status.CANCELLED, true, time));
            originalEdges.stream().filter(edge -> !edges.contains(edge)).forEach(mapper::deletePrecedence);
            edges.stream().filter(edge -> !originalEdges.contains(edge)).forEach(mapper::insertPrecedence);
            for (long id : milestoneMoves.keySet()) {
                Milestone milestone = milestones.get(id);
                Long next = milestoneMoves.get(id);
                mapper
                    .updateMilestonePhase(new Milestone(id, goal.id(), next, milestone.name(), milestone.description(),
                        milestone.expectedDate(), milestone.status(), milestone.achievedAt(), milestone.version() + 1,
                        milestone.createdAt(), time));

                taskAttributions.applyMilestoneMove(alignment.get(id), time);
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
                replaceConditions(id, null, conditions, time);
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
                replaceConditions(null, id, conditions, time);
            });

            mapper.updateRouteVersion(goal.id(), goal.version() + 1, time);

        }

        private void replaceConditions(Long phaseId, Long milestoneId, List<ConditionDTO> conditions,
            long time) {
            long owner = phaseId == null ? milestoneId : phaseId;
            List<ConditionRow> old = old(owner);
            for (ConditionRow row : old) {
                mapper.retireCondition(row.id(), time);

            }
            int order = 0;
            for (ConditionDTO condition : conditions) {
                long id = ids.nextId(condition).longValue();
                Long referenced = condition.referencedMilestoneId() == null ? null
                    : GoalChangeSupport.id(condition.referencedMilestoneId());
                GoalRouteServiceImpl.this.conditions
                    .insert(new OutcomeCondition(id, milestoneId, phaseId, condition.content(), referenced,
                        order++, 0, time, time));

            }

        }
    }

    private static boolean ended(Phase phase) {
        return phase.status() == Phase.Status.CANCELLED || phase.status() == Phase.Status.COMPLETED;
    }

    private record Route(List<RouteEditDTO> edits, Map<String, Long> phaseIds, Map<String, Long> taskIds) {
    }

}
