package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.PlanItemExecution;
import com.planloom.execution.model.entity.QuickFeedback;
import com.planloom.execution.model.enums.DispositionKind;
import com.planloom.execution.model.enums.ExecutionStatus;
import com.planloom.execution.model.enums.SegmentOwnerType;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 任务的持久化读写。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskMapper extends BaseMapper<Task> {
    /**
     * 读取当前对象，软删除后仍可用原始读取解析历史。
     *
     * @param id 对象标识
     * @return 未删除的对象，缺失或已删除时为空
     */
    default Task selectActiveById(long id) {
        Task row = selectById(id);
        return row == null || row.deletedAt() != null ? null : row;
    }

    /**
     * 从根任务沿父子关系读取各任务的根标识和祖先阻断状态。
     *
     * @return 一条任务对应一条层级记录
     */
    List<HierarchyRow> hierarchy();

    /**
     * 从指定归属的根任务向下读取生命周期预览所需的待办任务。
     *
     * @param goalId 归属目标
     * @param milestoneId 若有值则限定里程碑
     * @return 具有指定归属范围的待办任务和祖先状态
     */
    List<LifecycleTaskRow> lifecycleTasks(@Param("goalId") long goalId, @Param("milestoneId") Long milestoneId);

    /**
     * 批量读取所选任务的直接前置。
     *
     * @param ids 任务标识 JSON 列表
     * @return 当前前置关系与实际状态
     */
    List<PlanPredecessorRow> planPredecessors(String ids);

    /**
     * 批量读取所选任务的最近一次状态修订。
     *
     * @param ids 任务标识 JSON 列表
     * @return 有状态修订的任务及修订时刻
     */
    List<StatusChangeRow> planStatusChanges(String ids);

    /**
     * 输入任务及其直接前置的读取行。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PlanPredecessorRow(long taskId, long id, String name, TaskStatus status) {
    }

    /**
     * 任务的最近一次状态修订时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    record StatusChangeRow(long taskId, long occurredAt) {
    }

    /**
     * 统计带引用的任务是否都已存在。
     *
     * @param ids 任务标识 JSON 列表
     * @return 已存在的任务数
     */
    long countReferences(String ids);

    /**
     * 批量读取计划内的有效执行时段。
     *
     * @return 按任务汇总的本身投入与开始事实
     */
    List<ExecutionRow> plannedSegments();

    /**
     * 批量读取计划外的有效执行时段。
     *
     * @return 按任务汇总的本身投入与开始事实
     */
    List<ExecutionRow> unplannedSegments();

    /**
     * 批量读取正式计划项产生的开始事实。
     *
     * @return 按任务汇总的开始事实
     */
    List<ExecutionRow> plannedStates();

    /**
     * 读取任务最近一次状态修订的时刻。
     *
     * @param taskId 任务标识
     * @return 修改时刻，无修订时为空
     */
    Long statusChangedAt(long taskId);

    /**
     * 读取标记为待确认变更主目标的任务。
     *
     * @return 任务标识列表
     */
    List<Long> pendingTaskIds();

    /**
     * 批量读取指定任务的后代，含本身。
     *
     * @param taskId 子树根标识
     * @return 子树中的任务
     */
    List<Task> subtree(long taskId);

    /**
     * 批量读取多个根任务及其现存后代。
     *
     * @param rootIds JSON 数组形式的根任务标识
     * @return 按根任务及后代标识排序的任务
     */
    List<RootedTask> rootedTasks(String rootIds);

    /**
     * 删除影响中的根任务及后代。
     *
     * @author silas
     * @since 2026-11-25
     */
    record RootedTask(long rootId, long id, String name, long version) {
    }

    /**
     * 批量读取一项任务的全部直接前置与后续。
     *
     * @param taskId 任务标识
     * @param includeDeleted 是否包含受永久删除外键约束保护的软删除关系
     * @return 关系与当前目标状态
     */
    List<DependencyRow> related(@Param("taskId") long taskId, @Param("includeDeleted") boolean includeDeleted);

    /**
     * 批量读取由范围以外的任务指向范围内任务的强制依赖，以同时定位前置任务和后续任务。
     *
     * @param taskIds JSON 数组形式的范围内任务标识
     * @return 按前置任务、后续任务标识排序的依赖
     */
    List<IncomingDependency> incomingDependencies(String taskIds);

    /**
     * 读取指定任务当前持有的直接依赖边。
     *
     * @param taskId 任务标识
     * @return 按前置任务标识排序的依赖
     */
    List<TaskDependency> dependencies(long taskId);

    /**
     * 读取自身、父任务及所有祖先，由近及远。
     *
     * @param taskId 任务标识
     * @return 自身与全部祖先
     */
    List<Task> ancestors(long taskId);

    /**
     * 判断任务有无阻止永久删除的保留事实。
     *
     * @param taskId 任务标识
     * @return 是否存在需保留的事实或结构引用
     */
    default boolean hasBusinessHistory(long taskId) {
        return hasTaskRelations(taskId) || hasEvidenceOrReview(taskId) || hasCorrectionOrDraftItem(taskId)
            || hasUnscheduledOrFormalItem(taskId) || hasUnplannedActivity(taskId);
    }

    /**
     * 查询删除任务前需保留的父子和依赖关系。
     *
     * @param taskId 任务标识
     * @return 是否存在对应的保留事实
     */
    boolean hasTaskRelations(long taskId);

    /**
     * 查询删除任务前需保留的成果证明和复习序列。
     *
     * @param taskId 任务标识
     * @return 是否存在对应的保留事实
     */
    boolean hasEvidenceOrReview(long taskId);

    /**
     * 查询删除任务前需保留的归属更正和草稿项。
     *
     * @param taskId 任务标识
     * @return 是否存在对应的保留事实
     */
    boolean hasCorrectionOrDraftItem(long taskId);

    /**
     * 查询删除任务前需保留的待排记录或正式计划项。
     *
     * @param taskId 任务标识
     * @return 是否存在对应的保留事实
     */
    boolean hasUnscheduledOrFormalItem(long taskId);

    /**
     * 查询删除任务前需保留的计划外活动。
     *
     * @param taskId 任务标识
     * @return 是否存在对应的保留事实
     */
    boolean hasUnplannedActivity(long taskId);

    /**
     * 判断任务有无待确认变更。
     *
     * @param taskId 任务标识
     * @return 是否存在至少一条待确认变更
     */
    boolean hasPendingChange(long taskId);

    /**
     * 判断指定任务是否已经永久删除。
     *
     * @param taskId 任务标识
     * @return 是否存在整行删除记录
     */
    boolean wasDeleted(long taskId);

    /**
     * 任务树之外的强制依赖关系与来源任务名称。
     *
     * @author silas
     * @since 2026-11-25
     */
    record IncomingDependency(long taskId, long dependentId, String dependentName) {
    }

    /**
     * 任务直接依赖关系的读取行。
     *
     * @author silas
     * @since 2026-11-20
     */
    record DependencyRow(long id, String name, TaskStatus status, boolean predecessor, String unmetReason,
        Long unmetReasonAt) {
    }

    /**
     * 批量汇总一棵子树的开始日期与有效时段耗时。
     *
     * @param taskIds 子树标识 JSON 数组
     * @return 每个有执行事实的子树节点一条记录
     */
    List<DetailExecutionRow> detailPlannedSegments(String taskIds);

    /**
     * 汇总选中任务的计划外有效时段。
     *
     * @param taskIds 子树标识 JSON 数组
     * @return 计划外时段的耗时和最早日期
     */
    List<DetailExecutionRow> detailUnplannedSegments(String taskIds);

    /**
     * 读取正式计划项产生的任务开始事实。
     *
     * @param taskIds 子树标识 JSON 数组
     * @return 任务正式计划最早的开始日期
     */
    List<DetailExecutionRow> detailPlannedStates(String taskIds);

    /**
     * 有效事实的聚合。
     *
     * @author silas
     * @since 2026-11-20
     */
    record DetailExecutionRow(long taskId, Long durationMillis, LocalDate firstExecutedDate) {
    }

    /**
     * 按最近七个有执行记录的日期批量读取任务本身的条目及全量日期计数。
     *
     * @param taskId 任务标识
     * @return 最近的执行条目，日期倒序
     */
    List<PlanSnapshotRow> executionPlanSnapshots(long taskId);

    /**
     * 按执行计划项批读当前状态。
     *
     * @param planIds 计划项标识 JSON 数组
     * @return 有效计划项的当前执行状态
     */
    List<PlanItemExecution> executionPlanStates(String planIds);

    /**
     * 读取选中任务执行历史的计划外来源。
     *
     * @param taskId 任务标识
     * @return 任务本身未作废的计划外活动
     */
    List<ActivityHistoryRow> executionActivityRows(long taskId);

    /**
     * 按执行条目汇总有效时段。
     *
     * @param planIds 计划项标识 JSON 数组
     * @param activityIds 计划外活动标识 JSON 数组
     * @return 各条目有效时段总量，只有运行中时段时总量为空
     */
    List<OwnerDurationRow> executionOwnerDurations(@Param("planIds") String planIds,
        @Param("activityIds") String activityIds);

    /**
     * 读取执行条目的当前处置。
     *
     * @param planIds 计划项标识 JSON 数组
     * @param activityIds 计划外活动标识 JSON 数组
     * @return 各条目的有效处置
     */
    List<ExecutionDispositionRow> executionDispositions(@Param("planIds") String planIds,
        @Param("activityIds") String activityIds);

    /**
     * 检查哪些计划项具有有效快捷反馈。
     *
     * @param planIds 计划项标识 JSON 数组
     * @return 有有效快捷反馈的计划项标识
     */
    List<Long> executionFeedbackOwners(String planIds);

    /** 最近一次正式版本中的任务时间段。 */
    record PlanSnapshotRow(long id, LocalDate date, long startAt, long endAt, Integer reviewRound) {
    }

    /** 任务关联的有效计划外活动及记录内容。 */
    record ActivityHistoryRow(long id, LocalDate date, String name, Integer progress, String position, String issue,
        String note, Integer reviewRound, long updatedAt) {
    }

    /** 执行条目有效时段总量。 */
    record OwnerDurationRow(Long planId, Long activityId, Long millis) {
    }

    /** 执行条目的有效处置。 */
    record ExecutionDispositionRow(Long planId, Long activityId, DispositionKind kind, LocalDate notBeforeDate) {
    }

    /**
     * 批量读取近期条目的有效执行时段。
     *
     * @param planIds 计划项标识的 JSON 数组
     * @param activityIds 计划外活动标识的 JSON 数组
     * @return 有效时段，按开始时刻排序
     */
    List<ExecutionSegment> recentSegments(@Param("planIds") String planIds, @Param("activityIds") String activityIds);

    /**
     * 批量读取近期计划项的有效快捷反馈。
     *
     * @param planIds 计划项标识的 JSON 数组
     * @return 各计划项的有效快捷反馈
     */
    List<QuickFeedback> recentQuickFeedback(String planIds);

    /**
     * 执行历史条目、当天耗时和任务本身的全量估计进度。
     *
     * @author silas
     * @since 2026-11-20
     */
    record RecentExecutionRow(SegmentOwnerType kind, long id, LocalDate businessDate, String title, String zoneId,
        Long plannedStartAt, Long plannedEndAt, ExecutionStatus executionStatus, Long durationMillis,
        Integer estimatedProgress, String executionPosition, String issue, String note, Integer reviewRound,
        Long reviewPassConfirmedAt, DispositionKind disposition, LocalDate notBeforeDate,
        long dayCount, Long dayMillis, Integer latestProgress, LocalDate latestProgressDate) {
    }

    /**
     * 任务所属根节点和祖先阻断状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record HierarchyRow(long taskId, long rootId, boolean blockedAncestor) {
    }

    /**
     * 目标生命周期预览只读取当前待办任务与祖先状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record LifecycleTaskRow(long taskId, long rootId, boolean blockedAncestor, String name) {
    }

    /**
     * 同一执行事实来源的任务投入和最近执行时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ExecutionRow(long taskId, Long durationMillis, long lastExecutedAt) {
    }
}
