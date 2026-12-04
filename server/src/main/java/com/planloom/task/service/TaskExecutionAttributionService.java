package com.planloom.task.service;

import com.planloom.task.model.entity.AttributionCorrection;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * 在执行写事务中保存执行时段开始时的目标归属。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface TaskExecutionAttributionService {
    /**
     * 按任务有效归属区间与已确认更正替换时段的物化目标，用于时段创建和开始时刻修订。
     *
     * @param segmentId 已写入的执行时段
     * @param taskId 对应任务，未关联时为 {@code null}
     * @param businessDate 时段开始所属的业务日期
     * @param startedAt 时段开始时间戳（毫秒）
     */
    public void materialize(long segmentId, Long taskId, LocalDate businessDate, long startedAt);

    /**
     * 在永久删除时段的事务中清理该时段的物化归属。
     *
     * @param segmentId 执行时段标识
     */
    public void removeForSegment(long segmentId);

    /**
     * 用同一归属算法模拟更正，按时段标识稳定排列，便于校验预览依据。
     *
     * @param candidate 待确认的历史更正
     * @return 会改写归属的全部时段，包括运行中及可恢复的作废时段
     */
    public List<SegmentChange> preview(AttributionCorrection candidate);

    /**
     * 读取与更正使用同一范围的实际执行时段及其物化目标。
     *
     * @param taskId 任务标识
     * @param from 首个业务日期
     * @param to 最后一个业务日期
     * @return 范围内当前执行时段的全部归属
     */
    public List<SegmentAttribution> current(long taskId, LocalDate from, LocalDate to);

    /**
     * 在更正确认的事务中批量更新物化归属。
     *
     * @param changes 同事务内重算的时段变化
     */
    public void replace(List<SegmentChange> changes);

    /**
     * 执行时段和当前物化目标。
     *
     * @author silas
     * @since 2026-12-03
     */
    public record SegmentAttribution(long id, LocalDate date, long startedAt, Long endedAt, boolean voided,
        Set<Long> goals) {
    }

    /**
     * 预览依据所绑定的时段、统计事实和有效目标变化。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record SegmentChange(long id, LocalDate date, long startedAt, Long endedAt, Long voidedAt,
        Set<Long> before, Set<Long> after) {
    }
}
