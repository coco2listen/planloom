package com.planloom.goal.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.YearMonth;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record GoalProgressVO(StatusCountsVO phaseCounts, ProgressRatioVO tasks,
    Long totalInvestmentSeconds, Long monthInvestmentSeconds, YearMonth month) {
    public record StatusCountsVO(long notStarted, long inProgress, long completed, long cancelled) {
    }

    public record ProgressRatioVO(long done, long total) {
    }
}
