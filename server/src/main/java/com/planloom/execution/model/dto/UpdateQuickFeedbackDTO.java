package com.planloom.execution.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 按快捷反馈自己的版本修改附加信息。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateQuickFeedbackDTO(@NotNull @Min(0) Long baseVersion,
    JsonNullable<@Min(1) Integer> reasonableMinutes, JsonNullable<LocalDate> reconsiderDate) {
    public UpdateQuickFeedbackDTO {
        reasonableMinutes = reasonableMinutes == null ? JsonNullable.undefined() : reasonableMinutes;
        reconsiderDate = reconsiderDate == null ? JsonNullable.undefined() : reconsiderDate;
    }
}
