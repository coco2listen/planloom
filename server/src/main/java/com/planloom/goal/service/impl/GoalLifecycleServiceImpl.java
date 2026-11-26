package com.planloom.goal.service.impl;

import com.planloom.goal.service.GoalLifecycleService;
import com.planloom.goal.service.GoalChangeSupport;
import com.planloom.goal.service.GoalLifecycleCore;
import com.planloom.goal.service.GoalLifecycleExecutors;
import com.planloom.goal.service.GoalLifecyclePreviewService;
import com.planloom.goal.service.GoalService;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.converter.GoalReadConverter;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.model.dto.MajorActionDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.vo.GoalHeaderVO;
import com.planloom.goal.model.vo.GoalStatusImpactVO;
import com.planloom.goal.model.vo.GoalWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneStatusImpactVO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO;
import com.planloom.goal.model.vo.MilestoneWriteOutcomeVO.Outcome;
import com.planloom.goal.service.GoalLifecycleCore.Action;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.pendingchange.service.PendingChangeService.Proposal;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Web 生命周期写入和 MCP 提议的事务入口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalLifecycleServiceImpl implements GoalLifecycleService {
    private final GoalLifecycleCore core;

    private final GoalChangeSupport support;

    private final PendingChangeService pending;

    private final AuditService audit;

    private final GoalService goals;

    private final GoalReadConverter views;

    private final GoalMapper mapper;

    private final BusinessDayService businessDays;

    private final Clock clock;

    /**
     * @param id 目标标识
     * @param action 准备执行的动作
     * @param request 当前版本
     * @return 当前目标变更影响
     */
    @Override
    @Transactional(readOnly = true)
    public GoalStatusImpactVO previewGoal(long id, Action action, VersionedActionDTO request) {
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), false);
        return core.goal(goal, action, clock.instant(), null).preview();
    }

    /**
     * @param id 里程碑标识
     * @param action 准备执行的动作
     * @param request 当前版本
     * @return 当前里程碑变更影响
     */
    @Override
    @Transactional(readOnly = true)
    public MilestoneStatusImpactVO previewMilestone(long id, Action action, VersionedActionDTO request) {
        Milestone milestone = support.existingMilestone(id);
        GoalLifecycleCore.requireVersion(milestone.version(), request.baseVersion(), false);
        return core.milestone(milestone, action, clock.instant(), null).preview();
    }

    /**
     * @param id 目标标识
     * @param action 要执行的动作
     * @param request 请求参数
     * @param key 幂等键
     * @param mcp 是否为 MCP
     * @return 直接执行结果或待确认提议
     */
    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalWriteOutcomeVO goal(long id, Action action, MajorActionDTO request, String key, boolean mcp) {
        validateChannel(request, mcp);
        String operationName = action.operation(true);
        var replay = audit.replay(key, operationName, mcp, request, id,
            saved -> mcp ? pendingGoal(pending.get(saved.resourceId(), true))
                : appliedGoal(header(saved.resourceId())));
        if (replay != null) {
            return replay.body();
        }
        Instant now = clock.instant();
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), !mcp);
        var plan = core.goal(goal, action, now, mcp ? supersedes(request) : null);
        if (mcp) {
            return pendingGoal(propose(id, action, PendingChangeTargetType.GOAL, request, key, now,
                GoalLifecycleExecutors.goal(plan, action)));
        }
        GoalLifecyclePreviewService.verify(request.previewBasis(), plan.preview().previewBasis());
        long operation = audit.operation(operationName, false, now);
        plan.execution().apply(operation);
        audit.record(key, operationName, false, request, id, HttpStatus.OK.value(), "GOAL", id, operation, now);
        return appliedGoal(header(id));
    }

    /**
     * @param id 里程碑标识
     * @param action 要执行的动作
     * @param request 请求参数
     * @param key 幂等键
     * @param mcp 是否为 MCP
     * @return 直接执行结果或待确认提议
     */
    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public MilestoneWriteOutcomeVO milestone(long id, Action action, MajorActionDTO request, String key, boolean mcp) {
        validateChannel(request, mcp);
        String operationName = action.operation(false);
        var replay = audit.replay(key, operationName, mcp, request, id,
            saved -> mcp ? MilestoneWriteOutcomeVO.pending(pending.get(saved.resourceId(), true))
                : MilestoneWriteOutcomeVO.applied(milestoneView(support.existingMilestone(saved.resourceId()))));
        if (replay != null) {
            return replay.body();
        }
        Instant now = clock.instant();
        Milestone milestone = support.existingMilestone(id);
        GoalLifecycleCore.requireVersion(milestone.version(), request.baseVersion(), !mcp);
        var plan = core.milestone(milestone, action, now, mcp ? supersedes(request) : null);
        if (mcp) {
            return MilestoneWriteOutcomeVO.pending(propose(id, action, PendingChangeTargetType.MILESTONE, request, key,
                now, GoalLifecycleExecutors.milestone(plan, action)));
        }
        GoalLifecyclePreviewService.verify(request.previewBasis(), plan.preview().previewBasis());
        long operation = audit.operation(operationName, false, now);
        plan.execution().apply(operation);
        audit.record(key, operationName, false, request, id, HttpStatus.OK.value(), "MILESTONE", id, operation, now);
        return MilestoneWriteOutcomeVO.applied(milestoneView(milestone));
    }

    /**
     * @param id 目标标识
     * @param archive 是否归档
     * @param request 当前版本
     * @param key 幂等键
     * @return 写入后的目标
     */
    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public GoalHeaderVO archive(long id, boolean archive, VersionedActionDTO request, String key) {
        String name = archiveOperation(archive);
        GoalHeaderVO replay = archiveResult(id, archive, request, key);
        if (replay != null) {
            return replay;
        }
        Goal goal = support.existingGoal(id);
        GoalLifecycleCore.requireVersion(goal.version(), request.baseVersion(), false);
        boolean terminal = goal.status() == Goal.Status.CANCELLED || goal.status() == Goal.Status.COMPLETED;
        boolean archived = goal.archivedAt() != null;
        if (!terminal || archive == archived) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION,
                "目标当前状态不允许此操作", problem -> problem.setCurrentStatus(goal.status().name()));
        }
        Instant now = clock.instant();
        long operation = audit.operation(name, false, now);
        long version = goal.version() + 1;
        Long archivedAt = archive ? now.toEpochMilli() : null;
        mapper.updateGoalLifecycle(id, goal.status(), archivedAt, version, now.toEpochMilli());
        audit.revision(operation, "GOAL", id, version, "archivedAt", goal.archivedAt(), archivedAt);
        audit.record(key, name, false, request, id, HttpStatus.OK.value(), "GOAL", id, operation, now);
        return header(id);
    }

    @Override
    @Transactional(readOnly = true)
    public GoalHeaderVO archiveResult(long id, boolean archive, VersionedActionDTO request, String key) {
        var replay =
            audit.replay(key, archiveOperation(archive), false, request, id, saved -> header(saved.resourceId()));
        return replay == null ? null : replay.body();
    }

    private static String archiveOperation(boolean archive) {
        return archive ? "archiveGoal" : "unarchiveGoal";
    }

    private PendingChangeVO propose(long id, Action action, PendingChangeTargetType target, MajorActionDTO request,
        String key, Instant now, Prepared<?> prepared) {
        boolean goal = target == PendingChangeTargetType.GOAL;
        return pending.propose(new Proposal(action.type(goal), target, id, request.aiNote(), supersedes(request),
            action.operation(goal), key, request, id), new GoalLifecycleExecutors.Payload(request.baseVersion()),
            prepared, now);
    }

    private GoalHeaderVO header(long id) {
        return views.header(support.existingGoal(id), businessDays.today(), false, mapper.statusChangedAt(id));
    }

    private MilestoneVO milestoneView(Milestone milestone) {
        return goals.detail(milestone.goalId(), false).milestones().stream()
            .filter(row -> row.milestoneId().equals(Long.toString(milestone.id()))).findFirst().orElseThrow();
    }

    private static GoalWriteOutcomeVO pendingGoal(PendingChangeVO change) {
        return new GoalWriteOutcomeVO(Outcome.PENDING_CHANGE, null, change);
    }

    private static GoalWriteOutcomeVO appliedGoal(GoalHeaderVO goal) {
        return new GoalWriteOutcomeVO(Outcome.APPLIED, goal, null);
    }

    private static Long supersedes(MajorActionDTO request) {
        return request.supersedesPendingChangeId() == null ? null
            : GoalChangeSupport.id(request.supersedesPendingChangeId());
    }

    private static void validateChannel(MajorActionDTO request, boolean mcp) {
        List<FieldError> errors = new ArrayList<>();
        if (mcp && request.previewBasis() != null) {
            errors.add(new FieldError("previewBasis", "MCP 不允许提交此字段"));
        }
        if (!mcp) {
            if (request.previewBasis() == null) {
                errors.add(new FieldError("previewBasis", "请先预览本次变更"));
            }
            if (request.aiNote() != null) {
                errors.add(new FieldError("aiNote", "Web 不允许提交此字段"));
            }
            if (request.supersedesPendingChangeId() != null) {
                errors.add(new FieldError("supersedesPendingChangeId", "Web 不允许提交此字段"));
            }
        }
        if (!errors.isEmpty()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求字段无效",
                problem -> problem.setFieldErrors(errors));
        }
    }
}
