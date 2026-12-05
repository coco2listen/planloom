package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 携带 Web 预览依据或 MCP 提议信息的历史归属更正。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CorrectTaskAttributionDTO(
    @NotNull LocalDate dateFrom,
    @NotNull LocalDate dateTo,
    @NotNull @Pattern(regexp = "[0-9]{1,19}") String fromGoalId,
    @JsonSetter(nulls = Nulls.SET) JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> toGoalId) {
}
