package com.planloom.stats.mapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 按业务日期批量读取统计的原始事实。多个归属单独读取，保持时段与计划项的身份唯一。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface StatsMapper {
    /** 一个业务日期的最后有效正式版本。 */
    record VersionRow(long id, String businessDate) {
    }

    /** 最新计划版本中的计划项。 */
    record PlannedRow(long id, String businessDate, long startAt, long endAt, long tagId) {
    }

    /** 含时段或计划项标识的历史目标归属。 */
    record GoalRow(long ownerId, long goalId) {
    }

    /** 有效时段及其承载对象。 */
    record SegmentRow(long id, String businessDate, long startedAt, Long endedAt, Long planItemId, Long tagId) {
    }

    /** 曾经属于正式计划项的标签。 */
    record PlanTagRow(long itemId, long tagId) {
    }

    /** 用于回显或筛选的分类引用。 */
    record CategoryRow(long id, String name, String colorKey, boolean deleted) {
    }

    /**
     * 读取范围内各业务日期的当前正式版本。
     *
     * @param from 业务日期起点
     * @param to 业务日期终点
     * @return 含首尾日期的正式版本
     */
    List<VersionRow> versions(@Param("from") String from, @Param("to") String to);

    /**
     * 读取各正式版本的计划项。
     *
     * @param versions 要读取的正式版本标识
     * @return 所有版本内容，每条计划项最多一个
     */
    List<PlannedRow> planned(@Param("versions") List<Long> versions);

    /**
     * 读取计划项开始时刻有效的目标归属。
     *
     * @param versions 正式版本标识
     * @return 计划项开始时刻对应的历史归属
     */
    List<GoalRow> planGoals(@Param("versions") List<Long> versions);

    /**
     * 读取范围内有效的执行时段。
     *
     * @param from 业务日期起点
     * @param to 业务日期终点
     * @return 有效时段，每个身份仅一行
     */
    List<SegmentRow> segments(@Param("from") String from, @Param("to") String to);

    /**
     * 读取有效且已结束的执行时段的物化归属。
     *
     * @param from 业务日期起点
     * @param to 业务日期终点
     * @return 有效结束时段的物化目标归属
     */
    List<GoalRow> segmentGoals(@Param("from") String from, @Param("to") String to);

    /**
     * 读取已经移出当前版本的计划项所属标签。
     *
     * @param ids 当前计划快照已经没有的计划项
     * @return 最近一个包含该项的版本所使用的活动标签
     */
    List<PlanTagRow> latestPlanTags(@Param("ids") Set<Long> ids);

    /**
     * 统计范围内仍有效的任务完成确认。
     *
     * @param from 业务日期起点
     * @param to 业务日期终点
     * @param goalFilter 是否按确认时的目标归属筛选
     * @param filterId 目标或活动标签标识，空值在目标筛选时表示未归属，否则表示全部
     * @return 确认完成的任务数，每项任务只计一次
     */
    long confirmedTasks(@Param("from") LocalDate from, @Param("to") LocalDate to,
        @Param("goalFilter") boolean goalFilter, @Param("filterId") Long filterId);

    /**
     * 读取目标的当前引用信息。
     *
     * @param ids 目标标识
     * @return 已存在的目标，含归档目标
     */
    List<CategoryRow> goals(@Param("ids") Set<Long> ids);

    /**
     * 读取活动标签的当前引用信息。
     *
     * @param ids 活动标签标识
     * @return 已存在的标签，含停用标签
     */
    List<CategoryRow> tags(@Param("ids") Set<Long> ids);
}
