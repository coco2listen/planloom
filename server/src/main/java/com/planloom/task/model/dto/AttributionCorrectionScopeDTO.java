package com.planloom.task.model.dto;

import com.planloom.common.model.dto.BaseVersionDeserializer;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * 任务历史归属更正的预览范围。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record AttributionCorrectionScopeDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @NotNull @Min(0) Long baseVersion,
    @NotNull LocalDate dateFrom,
    @NotNull LocalDate dateTo,
    @NotNull @Pattern(regexp = "[0-9]{1,19}") String fromGoalId,
    @JsonSetter(nulls = Nulls.SET) JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> toGoalId) {
}
