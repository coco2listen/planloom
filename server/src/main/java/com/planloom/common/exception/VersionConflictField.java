package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.generated.model.LastChange;
import org.openapitools.jackson.nullable.JsonNullable;

/** 冲突字段的当前值、请求值和该字段最后一次真实变更。 */
public record VersionConflictField(
        String field,
        @JsonInclude(JsonInclude.Include.ALWAYS) FieldValue currentValue,
        JsonNullable<FieldValue> proposedValue,
        LastChange lastChange) {}
