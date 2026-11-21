package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 从序列间隔和达标事实派生的轮次状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ReviewRoundStateVO(
    int round, int intervalDays, @JsonInclude(ALWAYS) LocalDate dueDate, @JsonInclude(ALWAYS) Long overdueDays,
    @JsonInclude(ALWAYS) LocalDate passBusinessDate, @JsonInclude(ALWAYS) Instant passConfirmedAt) {
}
