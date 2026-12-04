package com.planloom.task.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 在集合内新建条目的共享内容。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CreateCollectionItemDTO(@NotBlank @Size(max = 200) String title,
    @JsonSetter(nulls = Nulls.SET) @Size(max = 4000) String content) {
}
