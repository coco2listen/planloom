package com.planloom.dayplan.service;

import com.planloom.dayplan.model.enums.PlanItemKind;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 为执行等模块提供计划项身份、历史标题和当前内容的只读查询。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface DayPlanItemLookupService {
    /**
     * 正式计划当前版本中的计划项身份、日期、种类、任务引用和标题。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record CurrentItem(long id, LocalDate date, String title, PlanItemKind kind, Long taskId,
        Long reviewSequenceId, Integer reviewRound) {
    }

    /**
     * 检查计划项的稳定标识是否存在于身份记录。
     *
     * @param id 计划项标识
     * @return 是否存在该计划项标识
     */
    public boolean exists(long id);

    /**
     * 批量读取各计划项最近一次正式计划版本中的标题，用于历史记录展示。
     *
     * @param ids 待查询的计划项标识集合
     * @return 按计划项标识索引的可用历史标题
     */
    public Map<Long, String> titles(Set<Long> ids);

    /**
     * 读取正式计划当前版本中的指定计划项。
     *
     * @param id 计划项标识
     * @return 当前计划项，不存在时为空
     */
    public Optional<CurrentItem> currentItem(long id);

    /**
     * 读取指定计划项最后一次出现在正式计划时的任务引用，用于已有执行时段。
     *
     * @param id 稳定计划项标识
     * @return 任务标识，计划项无任务引用时为 {@code null}
     */
    public Long historicalTaskId(long id);
}
