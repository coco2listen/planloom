package com.planloom.task.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 新建集合时提供名称及首个关联任务。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CreateItemCollectionDTO(
    @NotBlank @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotBlank @Size(max = 200) String name) {
}
