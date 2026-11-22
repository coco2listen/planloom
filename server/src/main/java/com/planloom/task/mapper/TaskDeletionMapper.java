package com.planloom.task.mapper;

import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

/**
 * 查询任务永久删除时必须保留的业务事实。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface TaskDeletionMapper {
    /**
     * 读取正式计划快照引用以核对删除限制。
     *
     * @param id 任务标识
     * @return 正式计划快照引用
     */
    List<DatedReference> planItems(long id);

    /**
     * 读取草稿快照引用以核对删除限制。
     *
     * @param id 任务标识
     * @return 草稿快照引用
     */
    List<DatedReference> draftItems(long id);

    /**
     * 读取草稿未安排原因引用以核对删除限制。
     *
     * @param id 任务标识
     * @return 草稿未安排原因引用
     */
    List<DatedReference> unscheduled(long id);

    /**
     * 读取引用任务的计划外活动以核对删除限制。
     *
     * @param id 任务标识
     * @return 引用任务的计划外活动
     */
    List<DatedReference> unplanned(long id);

    /**
     * 读取计划外活动下的执行时段以核对删除限制。
     *
     * @param id 任务标识
     * @return 计划外活动下的执行时段
     */
    List<Execution> unplannedSegments(long id);

    /**
     * 读取正式计划项下的执行时段以核对删除限制。
     *
     * @param ids 计划项标识的 JSON 数组
     * @return 正式计划项下的执行时段
     */
    List<Execution> plannedSegments(String ids);

    /**
     * 读取引用任务的成果证明以核对删除限制。
     *
     * @param id 任务标识
     * @return 引用任务的成果证明
     */
    List<Long> evidence(long id);

    /**
     * 读取引用任务的复习序列以核对删除限制。
     *
     * @param id 任务标识
     * @return 引用任务的复习序列
     */
    List<Long> sequences(long id);

    /**
     * 读取引用任务的历史归属更正以核对删除限制。
     *
     * @param id 任务标识
     * @return 引用任务的历史归属更正
     */
    List<Long> corrections(long id);

    /** 快照引用的稳定事实，同一个计划项可出现在多个版本。 */
    record DatedReference(long id, long versionId, LocalDate businessDate) {
    }

    /** 时段统计只包含有效结束的时段。 */
    record Execution(long id, LocalDate businessDate, Long seconds) {
    }
}
