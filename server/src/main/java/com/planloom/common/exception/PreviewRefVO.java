package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 冲突详情中用于显示资源名称的引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"deleted", "id", "name", "type"})
public record PreviewRefVO(
        RefTargetType type,
        String id,
        @JsonInclude(JsonInclude.Include.ALWAYS) String name,
        boolean deleted) {}
