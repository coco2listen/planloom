package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 强制前置目标及原因。整组替换中保留既有边时可省略其原因。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record TaskDependencyDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String dependsOnTaskId,
    @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

}
