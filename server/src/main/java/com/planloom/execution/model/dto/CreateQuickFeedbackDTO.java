package com.planloom.execution.model.dto;

import com.planloom.execution.model.enums.QuickFeedbackKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 添加快捷反馈及确认替换互斥反馈的数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateQuickFeedbackDTO(@NotNull QuickFeedbackKind kind, @Min(1) Integer reasonableMinutes,
    LocalDate reconsiderDate, @Valid QuickFeedbackReplacementDTO replaces) {

    /**
     * 用户确认时看到的互斥反馈标识及版本。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record QuickFeedbackReplacementDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}-(TIME_SHORT|TIME_LONG|NOT_NOW)$") String quickFeedbackId,
        @NotNull @Min(0) Long baseVersion) {
    }
}
