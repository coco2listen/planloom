package com.planloom.pendingchange.model.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Size;

/**
 * 用户拒绝变更时提交的可空理由。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RejectPendingChangeDTO(
    @JsonProperty(required = true) @JsonSetter(nulls = Nulls.SET) @Size(max = 2000) String reason) {
}
