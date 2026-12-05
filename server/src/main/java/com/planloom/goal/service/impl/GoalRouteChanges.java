package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.dto.RouteEditDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddPrecedenceDTO;
import com.planloom.goal.model.dto.RouteEditDTO.AddTaskDTO;
import com.planloom.goal.model.dto.RouteEditDTO.CancelPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.NewPhaseDTO;
import com.planloom.goal.model.dto.RouteEditDTO.PhaseRefDTO;
import com.planloom.goal.model.dto.RouteEditDTO.PrecedenceIdsDTO;
import com.planloom.goal.model.dto.RouteEditDTO.RemovePrecedenceDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalRouteTaskEdits;
import com.planloom.goal.service.PhaseGraphService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
class GoalRouteChanges {
    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final GoalChangeSupport support;
    private final PhaseGraphService graphs;
    private final GoalRouteTaskEdits taskEdits;
    private final IdentifierGenerator ids;

    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    void apply(long goalId, List<RouteEditDTO> edits, Instant now) {
        Goal goal = support.requireGoal(goalId);
        if (goal.archivedAt() != null) {
            throw support.conflict(goal);
        }

        Map<Long, Phase> phases = mapper.phases(goalId).stream()
            .collect(Collectors.toMap(Phase::id, Function.identity()));
        Map<String, Long> newPhases = new LinkedHashMap<>();
        Map<String, Long> newTasks = HashMap.newHashMap(edits.size());
        Set<String> clientRefs = new HashSet<>();
        int order = phases.values().stream().mapToInt(Phase::displayOrder).max().orElse(-1) + 1;
        long time = now.toEpochMilli();
        for (RouteEditDTO edit : edits) {
            if (edit instanceof AddPhaseDTO add) {
                NewPhaseDTO phase = add.addPhase();
                long id = reserve(phase.clientRef(), clientRefs, newPhases);
                Phase row = new Phase(id, goalId, phase.name(), phase.description(), phase.expectedDate(),
                    Phase.Status.NOT_STARTED, order++, time, time);
                phases.put(id, row);
                phaseRows.insert(row);
            } else if (edit instanceof AddTaskDTO add) {
                reserve(add.addTask().clientRef(), clientRefs, newTasks);
            }
        }

        List<PhasePrecedence> added = new ArrayList<>();
        List<PhasePrecedence> removed = new ArrayList<>();
        Set<PhasePrecedence> previous = Set.copyOf(mapper.precedences(goalId));
        Set<PhasePrecedence> touched = new HashSet<>();
        Set<Long> cancelled = new HashSet<>();
        for (RouteEditDTO edit : edits) {
            switch (edit) {
                case AddPrecedenceDTO add: {
                    long predecessor = resolve(add.addPrecedence().predecessor(), phases, newPhases);
                    long successor = resolve(add.addPrecedence().successor(), phases, newPhases);
                    PhasePrecedence edge = new PhasePrecedence(goalId, predecessor, successor);
                    if (previous.contains(edge) || !touched.add(edge)) {
                        throw GoalChangeSupport.invalidReference("阶段先后关系已存在或重复");
                    }
                    added.add(edge);
                    break;
                }
                case RemovePrecedenceDTO remove: {
                    PrecedenceIdsDTO input = remove.removePrecedence();
                    PhasePrecedence edge = new PhasePrecedence(goalId,
                        GoalChangeSupport.id(input.predecessorPhaseId()),
                        GoalChangeSupport.id(input.successorPhaseId()));
                    if (!previous.contains(edge) || !touched.add(edge)) {
                        throw GoalChangeSupport.invalidReference("阶段先后关系不存在或重复");
                    }
                    removed.add(edge);
                    break;
                }
                case CancelPhaseDTO cancel: {
                    long id = GoalChangeSupport.id(cancel.cancelPhase().phaseId());
                    Phase phase = requirePhase(id, phases);
                    if (!cancelled.add(id) || phase.status() == Phase.Status.CANCELLED) {
                        throw GoalChangeSupport.invalidTransition("阶段已取消或重复取消");
                    }
                    mapper.updatePhaseStatus(new Phase(id, goalId, phase.name(), phase.description(),
                        phase.expectedDate(), Phase.Status.CANCELLED, phase.displayOrder(), phase.createdAt(), time));
                    break;
                }
                default:
                    break;
            }
        }

        graphs.updatePrecedences(goalId, added, removed);
        taskEdits.prepare(goal, edits, newTasks,
            phase -> resolve(phase, phases, newPhases), now).run();
    }

    private long reserve(String ref, Set<String> seen, Map<String, Long> mapped) {
        if (!seen.add(ref)) {
            throw GoalChangeSupport.invalidReference("clientRef 在同一请求中必须唯一");
        }
        long id = ids.nextId(ref).longValue();
        mapped.put(ref, id);
        return id;
    }

    private static long resolve(PhaseRefDTO phase, Map<Long, Phase> phases, Map<String, Long> refs) {
        Long id = phase.clientRef() == null ? Long.valueOf(GoalChangeSupport.id(phase.phaseId()))
            : refs.get(phase.clientRef());
        return requirePhase(id, phases).id();
    }

    private static Phase requirePhase(Long id, Map<Long, Phase> phases) {
        Phase phase = id == null ? null : phases.get(id);
        if (phase == null) {
            throw GoalChangeSupport.invalidReference("阶段引用不存在或不属于本目标");
        }
        return phase;
    }
}
