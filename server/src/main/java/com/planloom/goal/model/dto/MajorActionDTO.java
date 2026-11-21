package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * Web 携带预览依据，MCP 可附上提议说明或要取代的提议。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record MajorActionDTO(@NotNull @Min(0) Long baseVersion,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "pv1:[0-9a-f]{64}") String previewBasis,
    @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String aiNote,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId) {
}
