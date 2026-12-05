package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.common.patch.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.mapper.OutcomeConditionMapper;
import com.planloom.goal.mapper.PhaseMapper;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.model.dto.ConditionDTO;
import com.planloom.goal.model.dto.CreateMilestoneDTO;
import com.planloom.goal.model.dto.CreatePhaseDTO;
import com.planloom.goal.model.dto.UpdateGoalDTO;
import com.planloom.goal.model.dto.UpdateInfoDTO;
import com.planloom.goal.model.dto.UpdateMilestoneDTO;
import com.planloom.goal.model.dto.UpdatePhaseDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.goal.model.vo.GoalImpactVO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.service.GoalEditService;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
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
    private final MilestoneMapper milestoneRows;
    private final OutcomeConditionMapper conditionRows;
    private final PhaseMapper phaseRows;
    private final GoalReadConverter views;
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
            current.status(), current.archivedAt(), current.version() + 1, current.createdAt(), now.toEpochMilli(),
            null, edits.submitNullable("nature", current.nature(), input.nature()),
            edits.submitNullable("progressNote", current.progressNote(), input.progressNote()),
            edits.submit("recentFocus", current.recentFocus(), input.recentFocus()));
        edits.requireSubmitted();
        if (current.status() == Goal.Status.COMPLETED && edits.changed(COMPLETION_CRITERIA)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, "已完成目标的完成标准已锁定",
                problem -> problem.setLockedFields(List.of(new FieldError(COMPLETION_CRITERIA, "须先撤销完成"))));
        }
        if (edits.changed()) {
            mapper.updateGoalProperties(next);
        }
        return goalResult(edits.changed() ? next : current,
            edits.changed(DEADLINE_DATE) || edits.changed(PRIORITY) || edits.changed(COMPLETION_CRITERIA));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input) {
        Goal goal = requireGoal(goalId);
        requireOpenGoal(goal);
        List<Phase> currentPhases = mapper.phases(goalId);
        Map<Long, Phase> byId = currentPhases.stream().collect(Collectors.toMap(Phase::id, Function.identity()));
        Instant now = clock.instant();
        long id = identifiers.nextId(input).longValue();
        int order = currentPhases.isEmpty() ? 0 : currentPhases.getLast().displayOrder() + 1;
        Phase phase = new Phase(id, goalId, input.name(), input.description(), Phase.Status.NOT_STARTED, null, null,
            order, 0, now.toEpochMilli(), now.toEpochMilli());

        List<PhasePrecedence> added = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        for (String predecessorId : input.predecessorPhaseIds()) {
            long predecessor = referenceId(predecessorId);
            if (!byId.containsKey(predecessor) || !seen.add(predecessor)) {
                throw invalidReference("前驱阶段必须属于此目标，且不能重复");
            }
            added.add(new PhasePrecedence(goalId, predecessor, id));
        }
        phaseRows.insert(phase);
        graphs.addPrecedences(goalId, added);
        insertConditions(null, id, newConditions(input.exitConditions()), now.toEpochMilli());
        long version = goal.version() + 1;
        mapper.updateRouteVersion(goalId, version, now.toEpochMilli());
        return phaseView(phase);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PhaseVO updatePhase(long phaseId, UpdatePhaseDTO input) {
        UpdateInfoDTO info = new UpdateInfoDTO(input.name(), input.description());
        return editPhase(phaseId, info, input.exitConditions());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PhaseVO updatePhaseInfo(long phaseId, UpdateInfoDTO input) {
        return editPhase(phaseId, input, null);
    }

    private PhaseVO editPhase(long id, UpdateInfoDTO input, List<ConditionDTO> conditions) {
        Phase phase = requirePhase(id);
        Goal goal = requireGoal(phase.goalId());
        requireEditableChildren(goal);
        List<ConditionRow> current = conditions == null ? List.of() : mapper.conditions(List.of(id), List.of());
        FieldEdits edits = new FieldEdits();
        FieldEdits structure = new FieldEdits();
        String name = edits.submit("name", phase.name(), input.name());
        String description = edits.submitNullable("description", phase.description(), input.description());
        List<EditCondition> replacement = submitConditions(structure, EXIT_CONDITIONS, current, conditions);
        if (structure.changed(EXIT_CONDITIONS) && phase.status() != Phase.Status.NOT_STARTED) {
            throw routeChange(EXIT_CONDITIONS, "阶段开始后，修改退出条件须提交重大路线变更");
        }

        Instant now = clock.instant();
        if (conditions == null) {
            edits.requireSubmitted();
        }
        if (edits.changed() || structure.changed()) {
            long version = phase.version() + 1;
            if (structure.changed(EXIT_CONDITIONS)) {
                replaceConditions(null, id, current, replacement, now.toEpochMilli());
            }
            mapper.updatePhaseInfo(new Phase(id, goal.id(), name, description, phase.status(), phase.completedAt(),
                phase.skipConfirmedAt(), phase.displayOrder(), version, phase.createdAt(), now.toEpochMilli()));
        }
        return phaseView(phase);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MilestoneVO createMilestone(long goalId, CreateMilestoneDTO input) {
        requireOpenGoal(requireGoal(goalId));
        Long phaseId = input.phaseId() == null ? null : referenceId(input.phaseId());
        if (phaseId != null) {
            Phase phase = phaseRows.selectById(phaseId);
            if (phase == null || phase.goalId() != goalId || phase.status() == Phase.Status.CANCELLED) {
                throw invalidReference("里程碑只能归入同一目标下未取消的阶段");
            }
        }

        Instant now = clock.instant();
        long id = identifiers.nextId(input).longValue();
        Milestone milestone =
            new Milestone(id, goalId, phaseId, input.name(), input.description(), input.expectedDate(),
                Milestone.Status.NOT_ACHIEVED, null, 0, now.toEpochMilli(), now.toEpochMilli());
        milestoneRows.insert(milestone);
        insertConditions(id, null, newConditions(input.conditions()), now.toEpochMilli());
        return milestoneView(milestone);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MilestoneWriteOutcomeVO updateMilestone(long milestoneId, UpdateMilestoneDTO input) {
        UpdateInfoDTO info = new UpdateInfoDTO(input.name(), input.description());
        return editMilestone(milestoneId, info, input);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MilestoneVO updateMilestoneInfo(long milestoneId, UpdateInfoDTO input) {
        return editMilestone(milestoneId, input, null).milestone();
    }

    private MilestoneWriteOutcomeVO editMilestone(long id, UpdateInfoDTO input,
        UpdateMilestoneDTO fullInput) {
        boolean hasDetails = fullInput != null;
        Instant now = clock.instant();
        Milestone milestone = requireMilestone(id);
        requireEditableChildren(requireGoal(milestone.goalId()));
        if (milestone.status() == Milestone.Status.CANCELLED) {
            throw locked("status", "已取消里程碑只读");
        }

        FieldEdits edits = new FieldEdits();
        FieldEdits structure = new FieldEdits();
        String name = edits.submit("name", milestone.name(), input.name());
        String description = edits.submitNullable("description", milestone.description(), input.description());
        LocalDate date =
            edits.submitNullable(EXPECTED_DATE, milestone.expectedDate(), hasDetails ? fullInput.expectedDate() : null);
        List<ConditionDTO> conditions = hasDetails ? fullInput.conditions() : null;
        List<ConditionRow> current = conditions == null ? List.of() : mapper.conditions(List.of(), List.of(id));
        List<EditCondition> replacement = submitConditions(structure, CONDITIONS, current, conditions);
        if (structure.changed(CONDITIONS) && !canEditConditions(milestone)) {
            throw routeChange(CONDITIONS, "只有未开始阶段下的未达成里程碑可以普通修改成果条件");
        }

        if (conditions == null) {
            edits.requireSubmitted();
        }
        if (edits.changed() || structure.changed()) {
            long version = milestone.version() + 1;
            if (structure.changed(CONDITIONS)) {
                replaceConditions(id, null, current, replacement, now.toEpochMilli());
            }
            mapper
                .updateMilestoneInfo(new Milestone(id, milestone.goalId(), milestone.phaseId(), name, description, date,
                    milestone.status(), milestone.achievedAt(), version, milestone.createdAt(), now.toEpochMilli()));
        }
        return MilestoneWriteOutcomeVO.applied(milestoneView(milestone));
    }

    private boolean canEditConditions(Milestone milestone) {
        if (milestone.status() == Milestone.Status.ACHIEVED || milestone.phaseId() == null) {
            return false;
        }
        return requirePhase(milestone.phaseId()).status() == Phase.Status.NOT_STARTED;
    }

    private List<EditCondition> submitConditions(FieldEdits edits, String field, List<ConditionRow> current,
        List<ConditionDTO> proposed) {
        if (proposed == null) {
            return List.of();
        }
        List<EditCondition> before =
            current.stream().map(row -> new EditCondition(row.id(), new ConditionDTO(row.content(),
                row.referencedMilestoneId() == null ? null : row.referencedMilestoneId().toString()))).toList();
        List<EditCondition> after = before.stream().map(EditCondition::data).toList().equals(proposed)
            ? before : newConditions(proposed);
        // 仅在父对象的修订中存储 ID，成果正文由条件自己的修订管理。
        return edits.submitNullable(field, before, JsonNullable.of(after));
    }

    private List<EditCondition> newConditions(List<ConditionDTO> inputs) {
        return inputs.stream().map(input -> new EditCondition(identifiers.nextId(input).longValue(), input)).toList();
    }

    private void replaceConditions(Long milestoneId, Long phaseId, List<ConditionRow> old,
        List<EditCondition> replacements, long now) {
        for (ConditionRow row : old) {
            mapper.retireCondition(row.id(), now);
        }
        insertConditions(milestoneId, phaseId, replacements, now);
    }

    private void insertConditions(Long milestoneId, Long phaseId, List<EditCondition> conditions,
        long now) {
        int order = 0;
        for (EditCondition condition : conditions) {
            ConditionDTO input = condition.data();
            Long referencedId =
                input.referencedMilestoneId() == null ? null : referenceId(input.referencedMilestoneId());
            if (referencedId != null) {
                Milestone referenced = milestoneRows.selectById(referencedId);
                if (phaseId == null || referenced == null || !phaseId.equals(referenced.phaseId())) {
                    throw invalidReference("只有阶段退出条件可以引用本阶段的里程碑");
                }
            }
            long id = condition.id();
            conditionRows.insert(
                new OutcomeCondition(id, milestoneId, phaseId, input.content(), referencedId, order++, 0, now, now));
        }
    }

    private record EditCondition(long id, ConditionDTO data) {
    }

    private PhaseVO phaseView(Phase phase) {
        return goals.phase(phase.goalId(), phase.id());
    }

    private MilestoneVO milestoneView(Milestone milestone) {
        return goals.milestone(milestone.goalId(), milestone.id());
    }

    private Phase requirePhase(long id) {
        Phase phase = phaseRows.selectById(id);
        if (phase == null || mapper.selectActiveById(phase.goalId()) == null) {
            throw missing("未找到阶段");
        }
        return phase;
    }

    private Milestone requireMilestone(long id) {
        Milestone milestone = milestoneRows.selectById(id);
        if (milestone == null || mapper.selectActiveById(milestone.goalId()) == null) {
            throw missing("未找到里程碑");
        }
        return milestone;
    }

    private BusinessException missing(String message) {
        return new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, message);
    }

    private static void requireEditableChildren(Goal goal) {
        if (goal.status() == Goal.Status.CANCELLED) {
            throw GoalChangeSupport.goalConflict(goal);
        }
    }

    private static void requireOpenGoal(Goal goal) {
        if (goal.status() != Goal.Status.ACTIVE && goal.status() != Goal.Status.PAUSED) {
            throw GoalChangeSupport.goalConflict(goal);
        }
    }

    private static BusinessException locked(String field, String message) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.FIELD_LOCKED, message,
            problem -> problem.setLockedFields(List.of(new FieldError(field, message))));
    }

    private static BusinessException routeChange(String field, String message) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.ROUTE_CHANGE_REQUIRED, message,
            problem -> problem.setRouteChangeFields(List.of(new FieldError(field, message))));
    }

    private static long referenceId(String id) {
        try {
            return Long.parseLong(id);
        } catch (NumberFormatException error) {
            throw invalidReference("引用标识无效");
        }
    }

    private static BusinessException invalidReference(String message) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, message);
    }

    private Goal requireGoal(long goalId) {
        Goal goal = mapper.selectActiveById(goalId);
        if (goal == null) {
            throw missing("未找到目标");
        }
        return goal;
    }

    private GoalUpdateResultVO goalResult(Goal goal, boolean impact) {
        GoalImpactVO counts =
            impact ? new GoalImpactVO(milestoneRows.selectCount(
                Wrappers.<Milestone>query().eq("goal_id", goal.id()).in("status",
                    Milestone.Status.NOT_ACHIEVED, Milestone.Status.PAUSED)),
                mapper.todoTaskCount(goal.id())) : null;
        return new GoalUpdateResultVO(views.header(goal, businessDays.today()),
            counts);
    }
}
