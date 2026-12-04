package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 创建任务时指定的强制前置。原因由任务服务在幂等重放之后校验。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record CreateTaskDependencyDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String dependsOnTaskId,
    @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

}
