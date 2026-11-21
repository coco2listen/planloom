package com.planloom.rule.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 预览完整替换规则适用范围的影响。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record RuleScopeDraftDTO(
    @NotNull @Min(0) Long baseVersion, @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
    JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo) {
}
