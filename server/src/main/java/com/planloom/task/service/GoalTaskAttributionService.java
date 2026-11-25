package com.planloom.task.service;

import com.planloom.common.exception.DeletionBlockerVO.TaskDependencyDeletionReferenceVO;
import com.planloom.task.model.entity.TaskGoalLink;
import com.planloom.task.model.entity.TaskGoalPeriod;
import java.time.Instant;
import java.util.List;

/**
 * 目标软删除时处理专属任务与共享归属。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface GoalTaskAttributionService {
    /**
     * 读取移除指定目标后会改变归属的任务。
     *
     * @param goalId 待删除的目标
     * @return 当前归属的根任务及其完整归属
     */
    public List<AffectedTask> affected(long goalId);

    /**
     * 将根任务的当前归属应用到任务树中的每一项任务。
     *
     * @param roots 已读取完整归属的根任务
     * @return 含自身和后代的任务，子任务沿用根任务的归属
     */
    public List<AffectedTask> withDescendants(List<AffectedTask> roots);

    /**
     * 查找删除范围以外的任务对范围内任务的强制依赖。
     *
     * @param exclusiveTasks 目标专属任务及其子任务
     * @return 需要先处理的依赖与两端任务引用
     */
    public List<TaskDependencyDeletionReferenceVO> externalDependencies(List<AffectedTask> exclusiveTasks);

    /**
     * 读取当前或历史上归属于指定目标的区间。
     *
     * @param goalId 待删除的目标
     * @return 预览所依据的归属区间
     */
    public List<TaskGoalPeriod> periodsForGoal(long goalId);

    /**
     * 在目标删除事务中标记专属任务，解除共享任务的当前归属，关闭归属区间。
     *
     * @param goalId 待删除的目标
     * @param exclusive 要标记删除的专属任务及其后代
     * @param shared 仅需更新当前归属的共享根任务
     * @param operation 删除操作
     * @param now 操作时刻
     */
    public void deleteForGoal(long goalId, List<AffectedTask> exclusive, List<AffectedTask> shared,
        long operation, Instant now);

    /** 删除目标会改变当前归属的任务。 */
    public record AffectedTask(long id, String name, long version, List<TaskGoalLink> links) {
    }
}
