package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record CreateTaskDependencyDTO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String dependsOnTaskId,
    @JsonSetter(nulls = Nulls.FAIL) @Size(min = 1, max = 2000) String unmetReason) {

}
