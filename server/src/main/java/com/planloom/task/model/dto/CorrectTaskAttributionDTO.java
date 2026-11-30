package com.planloom.task.model.dto;

import com.planloom.common.model.dto.BaseVersionDeserializer;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * 携带 Web 预览依据或 MCP 提议信息的历史归属更正。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record CorrectTaskAttributionDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @NotNull @Min(0) Long baseVersion,
    @NotNull LocalDate dateFrom,
    @NotNull LocalDate dateTo,
    @NotNull @Pattern(regexp = "[0-9]{1,19}") String fromGoalId,
    @JsonSetter(nulls = Nulls.SET) JsonNullable<@Pattern(regexp = "[0-9]{1,19}") String> toGoalId,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "pv1:[0-9a-f]{64}") String previewBasis,
    @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String aiNote,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId) {
}
