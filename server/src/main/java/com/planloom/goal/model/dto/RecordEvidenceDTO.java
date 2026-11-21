package com.planloom.goal.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 记录或替换成果证明。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record RecordEvidenceDTO(
    @NotNull @Min(0) Long baseVersion,
    @NotBlank @Size(max = 4000) String content,
    @JsonSetter(nulls = Nulls.FAIL) @Size(max = 2000) String linkUrl,
    @JsonSetter(nulls = Nulls.FAIL) @Size(max = 2000) String localPath,
    @JsonSetter(nulls = Nulls.FAIL) @Pattern(regexp = "[0-9]{1,19}") String taskId) {
}
