package com.planloom.execution.model.dto;

import com.planloom.execution.model.enums.QuickFeedbackKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record CreateQuickFeedbackDTO(@NotNull QuickFeedbackKind kind, @Min(1) Integer reasonableMinutes,
    LocalDate reconsiderDate, @Valid QuickFeedbackReplacementDTO replaces) {

    public record QuickFeedbackReplacementDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") String quickFeedbackId,
        @NotNull @Min(0) Long baseVersion) {
    }
}
