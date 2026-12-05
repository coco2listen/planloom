package com.planloom.repetition.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import static com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS;

public record ReviewRoundStateVO(
    int round, int intervalDays, @JsonInclude(ALWAYS) LocalDate dueDate, @JsonInclude(ALWAYS) Long overdueDays,
    @JsonInclude(ALWAYS) LocalDate passBusinessDate, @JsonInclude(ALWAYS) Instant passConfirmedAt,
    @JsonInclude(JsonInclude.Include.NON_EMPTY) List<ReviewInvestmentVO> investments) {

    public ReviewRoundStateVO withInvestments(List<ReviewInvestmentVO> facts) {
        return new ReviewRoundStateVO(round, intervalDays, dueDate, overdueDays, passBusinessDate, passConfirmedAt,
            facts);
    }
}
