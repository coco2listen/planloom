package com.planloom.pendingchange.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;

/**
 * 按当前对象状态解析的主目标引用。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChangeTargetVO(PendingChangeTargetType type, @JsonInclude(JsonInclude.Include.ALWAYS) String id,
    @JsonInclude(JsonInclude.Include.ALWAYS) String name, boolean deleted) {
}
