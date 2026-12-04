package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

/**
 * 从序列间隔和达标事实派生的轮次状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ReviewRoundStateVO(
    int round, int intervalDays, @JsonInclude(ALWAYS) LocalDate dueDate, @JsonInclude(ALWAYS) Long overdueDays,
    @JsonInclude(ALWAYS) LocalDate passBusinessDate, @JsonInclude(ALWAYS) Instant passConfirmedAt,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {

    /**
     * 在独立的业务计算结果中附上实际投入。
     *
     * @param facts 本轮实际投入
     * @return 包含实际投入的轮次
     */
    public ReviewRoundStateVO withInvestments(List<ReviewInvestmentVO> facts) {
        return new ReviewRoundStateVO(round, intervalDays, dueDate, overdueDays, passBusinessDate, passConfirmedAt,
            facts);
    }
}
