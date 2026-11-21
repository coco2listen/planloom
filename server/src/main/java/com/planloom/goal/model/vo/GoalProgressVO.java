package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.YearMonth;

/**
 * 目标进度与按执行时段归属计算的投入。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalProgressVO(StatusCountsVO phaseCounts, MilestoneCountsVO milestoneCounts, ProgressRatioVO tasks,
    Long totalInvestmentSeconds, Long monthInvestmentSeconds, YearMonth month) {
    /**
     * 各阶段状态的计数。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record StatusCountsVO(long notStarted, long inProgress, long completed, long cancelled) {
    }

    /**
     * 各里程碑状态的计数。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record MilestoneCountsVO(long notAchieved, long paused, long achieved, long cancelled) {
    }

    /**
     * 已完成与全部任务数。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ProgressRatioVO(long done, long total) {
    }
}
