package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCollectionItemDTO(@NotBlank @Size(max = 200) String title,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String content) {
}
