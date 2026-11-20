package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;

/** 冲突详情中用于显示资源名称的引用。 */
public record PreviewRefVO(
        RefTargetType type,
        String id,
        @JsonInclude(JsonInclude.Include.ALWAYS) String name,
        boolean deleted) {}
