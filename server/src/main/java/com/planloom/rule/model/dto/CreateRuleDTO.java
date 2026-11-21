package com.planloom.rule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 提交规则正文和初始适用范围。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CreateRuleDTO(
    @NotNull @Size(min = 1, max = 4000) String body,
    @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
    JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo, @Size(min = 1, max = 2000) String aiNote,
    @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId) {
}
