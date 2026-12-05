package com.planloom.task.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateItemCollectionDTO(
    @NotBlank @Pattern(regexp = "^[0-9]{1,19}$") String taskId,
    @NotBlank @Size(max = 200) String name) {
}
