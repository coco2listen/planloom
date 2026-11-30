package com.planloom.common.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * 要求提交当前对象版本和预览依据的操作参数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PreviewedActionDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @NotNull @Min(0L) Long baseVersion,
    @NotNull @Pattern(regexp = "^pv1:[0-9a-f]{64}$") String previewBasis) {
}
