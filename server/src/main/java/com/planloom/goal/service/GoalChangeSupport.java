package com.planloom.goal.service;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.goal.mapper.GoalMapper;
import com.planloom.goal.mapper.MilestoneMapper;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 目标重大变更共用的读取、状态校验和修订写入。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class GoalChangeSupport {
    private final GoalMapper mapper;
    private final MilestoneMapper milestoneRows;
    private final AuditService audit;

    /**
     * @param id 目标标识
     * @return 已存在且未取消的目标
     */
    public Goal requireGoal(long id) {
        Goal goal = existingGoal(id);
        if (goal.status() == Goal.Status.CANCELLED) {
            throw goalConflict(goal);
        }
        return goal;
    }

    /**
     * @param id 里程碑标识
     * @return 已存在且未取消的里程碑
     */
    public Milestone requireMilestone(long id) {
        Milestone milestone = existingMilestone(id);
        if (milestone.status() == Milestone.Status.CANCELLED) {
            throw invalidTransition("已取消的里程碑不能修改");
        }
        return milestone;
    }

    /**
     * @param id 目标标识
     * @return 存在且可读取的目标
     */
    public Goal existingGoal(long id) {
        Goal goal = mapper.selectActiveById(id);
        if (goal == null) {
            throw missing("GOAL", id);
        }
        return goal;
    }

    /**
     * @param id 里程碑标识
     * @return 存在且可读取的里程碑
     */
    public Milestone existingMilestone(long id) {
        Milestone milestone = milestoneRows.selectById(id);
        if (milestone == null || mapper.selectActiveById(milestone.goalId()) == null) {
            throw missing("MILESTONE", id);
        }
        return milestone;
    }

    /**
     * @param goal 当前目标
     * @param base 提交时的版本
     */
    public static void checkVersion(Goal goal, long base) {
        if (base != goal.version()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "目标版本已更新",
                problem -> problem.setVersionConflict(
                    new VersionConflict(goal.version(), VersionConflict.OperationEnum.MODIFY, List.of())));
        }
    }

    /**
     * @param phase 原阶段
     * @param status 新状态
     * @param skipped 是否确认跳过
     * @param operation 审计记录
     * @param time 更新时间
     */
    public void setPhaseStatus(Phase phase, Phase.Status status, boolean skipped, long operation, long time) {
        long version = phase.version() + 1;
        Long completedAt = status == Phase.Status.COMPLETED ? Long.valueOf(time) : phase.completedAt();
        Long skipConfirmedAt = skipped ? Long.valueOf(time) : phase.skipConfirmedAt();
        mapper.updatePhaseStatus(new Phase(phase.id(), phase.goalId(), phase.name(), phase.description(),
            status, completedAt, skipConfirmedAt, phase.displayOrder(), version, phase.createdAt(), time));
        if (phase.status() != status) {
            audit.revision(operation, "PHASE", phase.id(), version, "status", phase.status(), status);
        }
        if (!Objects.equals(phase.completedAt(), completedAt)) {
            audit.revision(operation, "PHASE", phase.id(), version, "completedAt",
                phase.completedAt() == null ? null : Instant.ofEpochMilli(phase.completedAt()),
                completedAt == null ? null : Instant.ofEpochMilli(completedAt));
        }
        if (skipped) {
            audit.revision(operation, "PHASE", phase.id(), version, "skipConfirmedAt",
                phase.skipConfirmedAt(), skipConfirmedAt);
        }
    }

    /**
     * @param goal 当前目标
     * @return 标记当前目标状态的业务错误
     */
    public static BusinessException goalConflict(Goal goal) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.GOAL_STATUS_CONFLICT, "目标当前状态不允许此操作",
            problem -> problem.setGoalStatus(goal.status().name()));
    }

    /**
     * @param detail 状态转换被拒绝的原因
     * @return 状态冲突错误
     */
    public static BusinessException invalidTransition(String detail) {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, detail);
    }

    /**
     * @param detail 无效引用说明
     * @return 引用校验错误
     */
    public static BusinessException invalidReference(String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.REFERENCE_INVALID, detail);
    }

    /**
     * @param value 引用标识
     * @return 解析后的标识
     */
    public static long id(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException error) {
            throw invalidReference("引用标识无效");
        }
    }

    /**
     * @param type 引用类型
     * @param id 标识
     * @param name 名称
     * @return 前端使用的预览引用
     */
    public static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, false);
    }

    private BusinessException missing(String type, long id) {
        return mapper.deleted(type, id)
            ? new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该对象已永久删除")
            : new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到该对象");
    }
}
