package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.YearMonth;

/** 目标进度与按执行时段归属计算的投入。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalProgressVO(StatusCountsVO phaseCounts, MilestoneCountsVO milestoneCounts, ProgressRatioVO tasks,
    Long totalInvestmentSeconds, Long monthInvestmentSeconds, YearMonth month) {
    public record StatusCountsVO(long notStarted, long inProgress, long completed, long cancelled) {
    }

    public record MilestoneCountsVO(long notAchieved, long paused, long achieved, long cancelled) {
    }

    public record ProgressRatioVO(long done, long total) {
    }
}
