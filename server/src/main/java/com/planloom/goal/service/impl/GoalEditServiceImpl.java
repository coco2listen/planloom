package com.planloom.goal.service.impl;

import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;
import com.planloom.goal.service.GoalChangeSupport;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.common.patch.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalImpactVO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.service.GoalEditService;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoalEditServiceImpl implements GoalEditService {
    private static final String GOAL = "GOAL";
    private static final String PHASE = "PHASE";
    private static final String MILESTONE = "MILESTONE";

    private static final String COMPLETION_CRITERIA = "completionCriteria";
    private static final String DEADLINE_DATE = "deadlineDate";
    private static final String PRIORITY = "priority";
    private static final String EXIT_CONDITIONS = "exitConditions";
    private static final String CONDITIONS = "conditions";
    private static final String EXPECTED_DATE = "expectedDate";

    private final GoalMapper mapper;
    private final PhaseMapper phaseRows;
    private final BusinessDayService businessDays;
    private final Clock clock;
    private final GoalService goals;
    private final PhaseGraphService graphs;
    private final IdentifierGenerator identifiers;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public GoalUpdateResultVO updateGoal(long goalId, UpdateGoalDTO input) {
        Goal current = requireGoal(goalId);
        Instant now = clock.instant();
        FieldEdits edits = new FieldEdits();
        Goal next = new Goal(goalId,
            edits.submit("name", current.name(), input.name()),
            edits.submitNullable("description", current.description(), input.description()),
            edits.submitNullable("currentLevel", current.currentLevel(), input.currentLevel()),
            edits.submitNullable("expectedOutcome", current.expectedOutcome(), input.expectedOutcome()),
            edits.submitNullable(COMPLETION_CRITERIA, current.completionCriteria(), input.completionCriteria()),
            edits.submitNullable(DEADLINE_DATE, current.deadlineDate(), input.deadlineDate()),
            edits.submitNullable("resourceLimits", current.resourceLimits(), input.resourceLimits()),
            edits.submit(PRIORITY, current.priority(), input.priority()),
            current.status(), current.archivedAt(), current.createdAt(), now.toEpochMilli(),
            edits.submitNullable("nature", current.nature(), input.nature()),
            edits.submitNullable("progressNote", current.progressNote(), input.progressNote()),
            edits.submit("recentFocus", current.recentFocus(), input.recentFocus()));
        edits.requireSubmitted();
        if (edits.changed()) {
            mapper.updateGoalProperties(next);
        }
        return goalResult(edits.changed() ? next : current,
            edits.changed(DEADLINE_DATE) || edits.changed(PRIORITY) || edits.changed(COMPLETION_CRITERIA));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input) {
        requireEditableChildren(requireGoal(goalId));
        List<Phase> existing = mapper.phases(goalId);
        int order = existing.stream().mapToInt(Phase::displayOrder).max().orElse(-1) + 1;
        long id = identifiers.nextId(input).longValue();
        long time = clock.millis();
        Phase phase = new Phase(id, goalId, input.name(), input.description(), input.expectedDate(),
            Phase.Status.NOT_STARTED, order, time, time);
        Set<Long> allowed = existing.stream().map(Phase::id).collect(Collectors.toSet());
        List<PhasePrecedence> added = predecessors(phase, input.predecessorPhaseIds(), allowed);
        phaseRows.insert(phase);
        graphs.addPrecedences(goalId, added);
        return goals.phase(goalId, id);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input) {
        Phase current = phaseRows.selectById(phaseId);
        if (current == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到阶段");
        }
        long goalId = current.goalId();
        requireEditableChildren(requireGoal(goalId));
        FieldEdits edits = new FieldEdits();
        Phase next = new Phase(current.id(), goalId, edits.submit("name", current.name(), input.name()),
            edits.submitNullable("description", current.description(), input.description()),
            edits.submitNullable("expectedDate", current.expectedDate(), input.expectedDate()), current.status(),
            current.displayOrder(), current.createdAt(), clock.millis());
        if (input.predecessorPhaseIds() == null) {
            edits.requireSubmitted();
        } else {
            List<PhasePrecedence> previous = mapper.precedences(goalId, phaseId).stream()
                .filter(edge -> edge.successorPhaseId() == phaseId).toList();
            Set<Long> allowed = mapper.phases(goalId).stream().map(Phase::id).collect(Collectors.toSet());
            List<PhasePrecedence> proposed = predecessors(current, input.predecessorPhaseIds(), allowed);
            graphs.updatePrecedences(goalId, proposed.stream().filter(edge -> !previous.contains(edge)).toList(),
                previous.stream().filter(edge -> !proposed.contains(edge)).toList());
        }
        if (edits.changed()) {
            mapper.updatePhaseInfo(next);
        }
        return goals.phase(goalId, phaseId);
    }

    private static List<PhasePrecedence> predecessors(Phase phase, List<String> ids, Set<Long> allowed) {
        Set<Long> seen = new HashSet<>();
        return ids.stream().map(raw -> {
            long id = GoalChangeSupport.id(raw);
            boolean foreign = !allowed.contains(id) && id != phase.id();
            if (foreign || !seen.add(id)) {
                throw GoalChangeSupport.invalidReference("阶段前驱须属于同一目标且不可重复");
            }
            return new PhasePrecedence(phase.goalId(), id, phase.id());
        }).toList();
    }

    private static void requireEditableChildren(Goal goal) {
        if (goal.status() == Goal.Status.CANCELLED || goal.archivedAt() != null) {
            throw GoalChangeSupport.goalConflict(goal);
        }
    }

    private Goal requireGoal(long id) {
        Goal goal = mapper.selectById(id);
        if (goal == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到目标");
        }
        return goal;
    }

    private GoalUpdateResultVO goalResult(Goal goal, boolean impact) {
        return new GoalUpdateResultVO(goals.detail(goal.id()).goal(),
            impact ? new GoalImpactVO(mapper.todoTaskCount(goal.id())) : null);
    }
}
