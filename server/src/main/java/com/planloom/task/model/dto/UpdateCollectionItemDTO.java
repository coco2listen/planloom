package com.planloom.task.model.dto;

import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 更新条目时显式区分省略字段与清空内容。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record UpdateCollectionItemDTO(JsonNullable<@Size(max = 200) String> title,
    JsonNullable<@Size(max = 4000) String> content) {
}
