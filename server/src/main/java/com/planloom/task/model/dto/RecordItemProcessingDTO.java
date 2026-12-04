package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * 一次实际处理的来源任务、业务日期及可选结果。
 *
 * @author silas
 * @since 2026-12-03
 */
public record RecordItemProcessingDTO(
    @NotBlank @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotNull LocalDate businessDate,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String result) {
}
