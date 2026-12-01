package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.audit.model.enums.LastChange;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 冲突字段的当前值、请求值和该字段最后一次真实变更。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"currentValue", "field", "lastChange", "proposedValue"})
public record VersionConflictField(
    String field,
    @JsonInclude(JsonInclude.Include.ALWAYS) FieldValue currentValue,
    JsonNullable<FieldValue> proposedValue,
    LastChange lastChange) {
    public static VersionConflictField modification(String field, FieldValue current, FieldValue proposed,
        LastChange source) {
        return new VersionConflictField(field, current, JsonNullable.of(proposed), source);
    }

    public static VersionConflictField deletion(String field, FieldValue current, LastChange source) {
        return new VersionConflictField(field, current, JsonNullable.undefined(), source);
    }
}
