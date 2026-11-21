package com.planloom.task.service;

import com.planloom.task.model.dto.TaskListQueryDTO;
import com.planloom.task.model.vo.TaskListVO;
import com.planloom.task.model.vo.TaskVO;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import java.time.LocalDate;
import java.util.List;

/**
 * 任务读取能力，供写入回读及任务列表使用。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskQueryService {
    /**
     * 读取任务的属性和当前版本。
     *
     * @param taskId 任务标识
     * @param today 请求固定的业务日期
     * @param mcp 是否使用 MCP 渠道
     * @return 任务属性快照
     */
    public TaskVO view(long taskId, LocalDate today, boolean mcp);

    /**
     * 读取筛选并排序的任务。
     *
     * @param filters 已校验的筛选范围
     * @return 任务列表
     */
    public TaskListVO list(TaskListQueryDTO filters);

    /**
     * 读取直接或继承归属下的待办任务及每条可用于排程的归属路径。
     *
     * @param goalId 目标标识
     * @param milestoneId 可选里程碑标识
     * @return 按标识排序的任务及排程所需事实
     */
    public List<LifecycleTaskFacts> lifecycleFacts(long goalId, Long milestoneId);

    /**
     * 目标生命周期预览使用的任务及排程事实。
     *
     * @author silas
     * @since 2026-11-20
     */
    record LifecycleTaskFacts(PreviewRefVO task, boolean blockedAncestor, List<AttributionPath> paths) {
    }

    /**
     * 单条完整的归属路径。阶段可能来自里程碑自身的所属阶段。
     *
     * @author silas
     * @since 2026-11-20
     */
    record AttributionPath(long goalId, Goal.Status goalStatus, Long phaseId, Phase.Status phaseStatus,
        Long milestoneId, Milestone.Status milestoneStatus) {
        /** @return 当前路径是否可用于排程 */
        public boolean active() {
            return eligible(goalStatus, milestoneStatus);
        }

        /**
         * @param goal 替换或沿用的目标状态
         * @param milestone 替换或沿用的里程碑状态
         * @return 对应状态下能否沿此路径排程
         */
        public boolean eligible(Goal.Status goal, Milestone.Status milestone) {
            return goal == Goal.Status.ACTIVE
                && (phaseId == null || phaseStatus == Phase.Status.IN_PROGRESS)
                && (milestoneId == null || milestone == Milestone.Status.NOT_ACHIEVED
                    || milestone == Milestone.Status.ACHIEVED);
        }
    }
}
