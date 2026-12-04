package com.planloom.goal.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValue.RoutePrecedenceValue;
import com.planloom.common.exception.FieldValue.RouteValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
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
import com.planloom.goal.model.entity.RouteRevision;
import com.planloom.goal.model.vo.GoalImpactVO;
import com.planloom.goal.model.vo.GoalUpdateResultVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.PhaseVO;
import com.planloom.goal.service.GoalEditService;
import com.planloom.goal.service.GoalService;
import com.planloom.goal.service.PhaseGraphService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.MilestonePostponeExecutor;
import com.planloom.goal.service.MilestonePostponeExecutor.Postpone;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeService.Proposal;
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
import tools.jackson.databind.ObjectMapper;

/**
 * 普通写入在同一事务内核对版本、写入字段与记录修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalEditServiceImpl implements GoalEditService {
    private static final String UPDATE_GOAL = "updateGoal";
    private static final String CREATE_PHASE = "createPhase";
    private static final String CREATE_MILESTONE = "createMilestone";
    private static final String GOAL = "GOAL";
    private static final String PHASE = "PHASE";
    private static final String MILESTONE = "MILESTONE";
    private static final String OUTCOME_CONDITION = "OUTCOME_CONDITION";

    private static final String COMPLETION_CRITERIA = "completionCriteria";
    private static final String DEADLINE_DATE = "deadlineDate";
    private static final String PRIORITY = "priority";
    private static final String EXIT_CONDITIONS = "exitConditions";
    private static final String CONDITIONS = "conditions";
    private static final String EXPECTED_DATE = "expectedDate";

    private final AuditService audit;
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
    private final ObjectMapper json;
    private final PendingChangeService pendingChanges;
    private final MilestonePostponeExecutor postpones;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<GoalUpdateResultVO> updateGoal(long goalId, UpdateGoalDTO input, String key, boolean mcp) {
        AuditService.Replay<Receipt<GoalUpdateResultVO>> replay = audit.replay(key, UPDATE_GOAL, mcp, input, goalId,
            record -> new Receipt<>(record.operationId(),
                goalResult(requireGoal(record.resourceId()), mcp, mapper.hasGoalImpact(record.operationId()))));
        if (replay != null) {
            return replay.body();
        }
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
        long operation = audit.operation(UPDATE_GOAL, mcp, now);
        if (edits.changed()) {
            mapper.updateGoalProperties(next);
            edits.revise(audit, operation, GOAL, goalId, next.version());
        }
        audit.record(key, UPDATE_GOAL, mcp, input, goalId, 200, GOAL, goalId, operation, now);
        return new Receipt<>(operation, goalResult(edits.changed() ? next : current, mcp,
            edits.changed(DEADLINE_DATE) || edits.changed(PRIORITY) || edits.changed(COMPLETION_CRITERIA)));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public PhaseVO createPhase(long goalId, CreatePhaseDTO input, String key) {
        AuditService.Replay<PhaseVO> replay = audit.replay(key, CREATE_PHASE, true, input, goalId,
            record -> phaseView(requirePhase(record.resourceId()), true));
        if (replay != null) {
            return replay.body();
        }
        Goal goal = requireGoal(goalId);
        requireOpenGoal(goal);
        List<Phase> currentPhases = mapper.phases(goalId);
        List<PhasePrecedence> currentEdges = mapper.precedences(goalId);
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
        List<Phase> nextPhases = new ArrayList<>(currentPhases);
        nextPhases.add(phase);
        List<PhasePrecedence> nextEdges = new ArrayList<>(currentEdges);
        nextEdges.addAll(added);
        byId.put(id, phase);
        FieldEdits route = new FieldEdits();
        route.submitNullable("route", RouteRevision.of(currentPhases, currentEdges),
            JsonNullable.of(RouteRevision.of(nextPhases, nextEdges)), value -> routeDisplay(value, byId));
        route.check(audit, GOAL, goalId, goal.version(), input.baseVersion());

        phaseRows.insert(phase);
        graphs.addPrecedences(goalId, added);
        long operation = audit.operation(CREATE_PHASE, true, now);
        audit.initialRevision(operation, PHASE, id, "name", phase.name());
        audit.initialRevision(operation, PHASE, id, "description", phase.description());
        audit.initialRevision(operation, PHASE, id, "status", phase.status());
        insertConditions(operation, null, id, newConditions(input.exitConditions()), now.toEpochMilli());
        long version = goal.version() + 1;
        mapper.updateRouteVersion(goalId, version, now.toEpochMilli());
        route.revise(audit, operation, GOAL, goalId, version);
        audit.record(key, CREATE_PHASE, true, input, goalId, 201, PHASE, id, operation, now);
        return phaseView(phase, true);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<PhaseVO> updatePhase(long phaseId, UpdatePhaseDTO input, String key) {
        UpdateInfoDTO info = new UpdateInfoDTO(input.baseVersion(), input.name(), input.description());
        return editPhase(phaseId, info, input.exitConditions(), "updatePhase", true, input, key);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<PhaseVO> updatePhaseInfo(long phaseId, UpdateInfoDTO input, String key) {
        return editPhase(phaseId, input, null, "updatePhaseInfo", false, input, key);
    }

    private Receipt<PhaseVO> editPhase(long id, UpdateInfoDTO input, List<ConditionDTO> conditions,
        String operationName,
        boolean mcp, Object request, String key) {
        AuditService.Replay<Receipt<PhaseVO>> replay = audit.replay(key, operationName, mcp, request, id,
            record -> new Receipt<>(record.operationId(), phaseView(requirePhase(record.resourceId()), mcp)));
        if (replay != null) {
            return replay.body();
        }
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
        checkEdit(edits, structure, conditions, PHASE, id, phase.version(), input.baseVersion());

        Instant now = clock.instant();
        long operation = audit.operation(operationName, mcp, now);
        if (edits.changed() || structure.changed()) {
            long version = phase.version() + 1;
            if (structure.changed(EXIT_CONDITIONS)) {
                replaceConditions(operation, null, id, current, replacement, now.toEpochMilli());
            }
            mapper.updatePhaseInfo(new Phase(id, goal.id(), name, description, phase.status(), phase.completedAt(),
                phase.skipConfirmedAt(), phase.displayOrder(), version, phase.createdAt(), now.toEpochMilli()));
            edits.revise(audit, operation, PHASE, id, version);
            structure.revise(audit, operation, PHASE, id, version);
        }
        audit.record(key, operationName, mcp, request, id, 200, PHASE, id, operation, now);
        return new Receipt<>(operation, phaseView(phase, mcp));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public MilestoneVO createMilestone(long goalId, CreateMilestoneDTO input, String key) {
        AuditService.Replay<MilestoneVO> replay = audit.replay(key, CREATE_MILESTONE, true, input, goalId,
            record -> milestoneView(requireMilestone(record.resourceId()), true));
        if (replay != null) {
            return replay.body();
        }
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
        long operation = audit.operation(CREATE_MILESTONE, true, now);
        audit.initialRevision(operation, MILESTONE, id, "name", milestone.name());
        audit.initialRevision(operation, MILESTONE, id, "description", milestone.description());
        audit.initialRevision(operation, MILESTONE, id, "phase", phaseId == null ? null : phaseId.toString());
        audit.initialRevision(operation, MILESTONE, id, EXPECTED_DATE, milestone.expectedDate());
        audit.initialRevision(operation, MILESTONE, id, "status", milestone.status());
        insertConditions(operation, id, null, newConditions(input.conditions()), now.toEpochMilli());
        audit.record(key, CREATE_MILESTONE, true, input, goalId, 201, MILESTONE, id, operation, now);
        return milestoneView(milestone, true);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<MilestoneWriteOutcomeVO> updateMilestone(long milestoneId, UpdateMilestoneDTO input, String key) {
        UpdateInfoDTO info = new UpdateInfoDTO(input.baseVersion(), input.name(), input.description());
        return editMilestone(milestoneId, info, input, key);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public Receipt<MilestoneVO> updateMilestoneInfo(long milestoneId, UpdateInfoDTO input, String key) {
        Receipt<MilestoneWriteOutcomeVO> receipt = editMilestone(milestoneId, input, null, key);
        return new Receipt<>(receipt.operationId(), receipt.body().milestone());
    }

    private Receipt<MilestoneWriteOutcomeVO> editMilestone(long id, UpdateInfoDTO input, UpdateMilestoneDTO mcpInput,
        String key) {
        boolean mcp = mcpInput != null;
        String operationName = mcp ? "updateMilestone" : "updateMilestoneInfo";
        Object request = mcp ? mcpInput : input;
        Instant now = clock.instant();
        AuditService.Replay<Receipt<MilestoneWriteOutcomeVO>> replay =
            audit.replay(key, operationName, mcp, request, id,
                record -> new Receipt<>(record.operationId(), isPendingChange(record.resourceType())
                    ? MilestoneWriteOutcomeVO.pending(pendingChanges.get(record.resourceId(), mcp))
                    : MilestoneWriteOutcomeVO.applied(milestoneView(requireMilestone(record.resourceId()), mcp))));
        if (replay != null) {
            return replay.body();
        }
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
            edits.submitNullable(EXPECTED_DATE, milestone.expectedDate(), mcp ? mcpInput.expectedDate() : null);
        List<ConditionDTO> conditions = mcp ? mcpInput.conditions() : null;
        List<ConditionRow> current = conditions == null ? List.of() : mapper.conditions(List.of(), List.of(id));
        List<EditCondition> replacement = submitConditions(structure, CONDITIONS, current, conditions);
        boolean postponed =
            milestone.expectedDate() != null && (date == null || date.isAfter(milestone.expectedDate()));
        if (edits.changed(EXPECTED_DATE) && postponed) {
            boolean hasDescription = input.description() != null && input.description().isPresent();
            if (input.name() != null || hasDescription || conditions != null) {
                throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.POSTPONE_NOT_COMBINABLE,
                    "里程碑延期必须单独提交");
            }
            Postpone payload = new Postpone(date);
            Long supersedes = mcpInput.supersedesPendingChangeId() == null ? null
                : GoalChangeSupport.id(mcpInput.supersedesPendingChangeId());
            Proposal proposal = new Proposal(PendingChangeType.MILESTONE_POSTPONE, PendingChangeTargetType.MILESTONE,
                id, mcpInput.aiNote(), supersedes, operationName, key, mcpInput, id);
            Receipt<PendingChangeVO> proposed =
                pendingChanges.proposeWithReceipt(proposal, payload, postpones.prepare(id, payload, now), now);
            return new Receipt<>(proposed.operationId(), MilestoneWriteOutcomeVO.pending(proposed.body()));
        }
        if (mcp) {
            requireNoProposalMetadata(mcpInput);
        }
        if (structure.changed(CONDITIONS) && !canEditConditions(milestone)) {
            throw routeChange(CONDITIONS, "只有未开始阶段下的未达成里程碑可以普通修改成果条件");
        }
        checkEdit(edits, structure, conditions, MILESTONE, id, milestone.version(), input.baseVersion());

        long operation = audit.operation(operationName, mcp, now);
        if (edits.changed() || structure.changed()) {
            long version = milestone.version() + 1;
            if (structure.changed(CONDITIONS)) {
                replaceConditions(operation, id, null, current, replacement, now.toEpochMilli());
            }
            mapper
                .updateMilestoneInfo(new Milestone(id, milestone.goalId(), milestone.phaseId(), name, description, date,
                    milestone.status(), milestone.achievedAt(), version, milestone.createdAt(), now.toEpochMilli()));
            edits.revise(audit, operation, MILESTONE, id, version);
            structure.revise(audit, operation, MILESTONE, id, version);
        }
        audit.record(key, operationName, mcp, request, id, 200, MILESTONE, id, operation, now);
        return new Receipt<>(operation, MilestoneWriteOutcomeVO.applied(milestoneView(milestone, mcp)));
    }

    private void checkEdit(FieldEdits ordinary, FieldEdits structure, List<ConditionDTO> conditions,
        String entity, long id, long version, Long baseVersion) {
        if (conditions == null) {
            ordinary.requireSubmitted();
        } else {
            if (baseVersion == null) {
                throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
                    "修改条件需要提交 baseVersion");
            }
            structure.check(audit, entity, id, version, baseVersion);
        }
    }

    private static boolean isPendingChange(String resourceType) {
        return "PENDING_CHANGE".equals(resourceType);
    }

    private boolean canEditConditions(Milestone milestone) {
        if (milestone.status() == Milestone.Status.ACHIEVED || milestone.phaseId() == null) {
            return false;
        }
        return requirePhase(milestone.phaseId()).status() == Phase.Status.NOT_STARTED;
    }

    private static void requireNoProposalMetadata(UpdateMilestoneDTO input) {
        String field = input.aiNote() != null ? "aiNote" : "supersedesPendingChangeId";
        if (input.aiNote() != null || input.supersedesPendingChangeId() != null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "此字段仅适用于延期提议",
                problem -> problem.setFieldErrors(List.of(new FieldError(field, "此字段仅适用于延期提议"))));
        }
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
        return edits.submitNullable(field, before, JsonNullable.of(after),
            value -> FieldValue.text(
                json.writeValueAsString(value.stream().map(EditCondition::data).toList())),
            value -> value.stream().map(condition -> Long.toString(condition.id())).toList());
    }

    private List<EditCondition> newConditions(List<ConditionDTO> inputs) {
        return inputs.stream().map(input -> new EditCondition(identifiers.nextId(input).longValue(), input)).toList();
    }

    private void replaceConditions(long operation, Long milestoneId, Long phaseId, List<ConditionRow> old,
        List<EditCondition> replacements, long now) {
        for (ConditionRow row : old) {
            mapper.retireCondition(row.id(), now);
            audit.revision(operation, OUTCOME_CONDITION, row.id(), row.version() + 1, "retired", false, true);
        }
        insertConditions(operation, milestoneId, phaseId, replacements, now);
    }

    private void insertConditions(long operation, Long milestoneId, Long phaseId, List<EditCondition> conditions,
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
            audit.initialRevision(operation, OUTCOME_CONDITION, id, "content", input.content());
            audit.initialRevision(operation, OUTCOME_CONDITION, id, "referencedMilestone",
                referencedId == null ? null : referencedId.toString());
        }
    }

    /** 本次替换中保留或新分配的条件标识。 */
    private record EditCondition(long id, ConditionDTO data) {
    }

    private PhaseVO phaseView(Phase phase, boolean mcp) {
        return goals.phase(phase.goalId(), phase.id(), mcp);
    }

    private MilestoneVO milestoneView(Milestone milestone, boolean mcp) {
        return goals.milestone(milestone.goalId(), milestone.id(), mcp);
    }

    private Phase requirePhase(long id) {
        Phase phase = phaseRows.selectById(id);
        if (phase == null || mapper.selectActiveById(phase.goalId()) == null) {
            throw missing(PHASE, id, "未找到阶段");
        }
        return phase;
    }

    private Milestone requireMilestone(long id) {
        Milestone milestone = milestoneRows.selectById(id);
        if (milestone == null || mapper.selectActiveById(milestone.goalId()) == null) {
            throw missing(MILESTONE, id, "未找到里程碑");
        }
        return milestone;
    }

    private BusinessException missing(String type, long id, String message) {
        if (mapper.deleted(type, id)) {
            return new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该对象已永久删除");
        }
        return new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, message);
    }

    private static void requireEditableChildren(Goal goal) {
        if (goal.status() == Goal.Status.CANCELLED) {
            throw goalConflict(goal);
        }
    }

    private static void requireOpenGoal(Goal goal) {
        if (goal.status() != Goal.Status.ACTIVE && goal.status() != Goal.Status.PAUSED) {
            throw goalConflict(goal);
        }
    }

    private static BusinessException goalConflict(Goal goal) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT, "目标当前状态不允许此操作",
            problem -> problem.setGoalStatus(goal.status().name()));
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

    private static FieldValue routeDisplay(RouteRevision value, Map<Long, Phase> phases) {
        Function<String, PreviewRefVO> ref =
            id -> new PreviewRefVO(RefTargetType.PHASE, id, phases.get(Long.valueOf(id)).name(), false);
        return FieldValue.route(new RouteValue(value.phases().stream().map(ref).toList(),
            value.precedences().stream()
                .map(edge -> new RoutePrecedenceValue(ref.apply(edge.predecessor()), ref.apply(edge.successor())))
                .toList()));
    }

    private Goal requireGoal(long goalId) {
        Goal goal = mapper.selectActiveById(goalId);
        if (goal == null) {
            throw missing(GOAL, goalId, "未找到目标");
        }
        return goal;
    }

    private GoalUpdateResultVO goalResult(Goal goal, boolean mcp, boolean impact) {
        GoalImpactVO counts =
            impact ? new GoalImpactVO(milestoneRows.selectCount(
                Wrappers.<Milestone>query().eq("goal_id", goal.id()).in("status",
                    Milestone.Status.NOT_ACHIEVED, Milestone.Status.PAUSED)),
                mapper.todoTaskCount(goal.id())) : null;
        return new GoalUpdateResultVO(views.header(goal, businessDays.today(), mcp, mapper.statusChangedAt(goal.id())),
            counts);
    }
}
