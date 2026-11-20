package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.planloom.common.model.enums.TimeRange;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import lombok.experimental.Accessors;

/**
 * 版本冲突中按类型填写的字段值。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@RequiredArgsConstructor
@Accessors(chain = true)
public final class FieldValue {
    private final FieldValueType type;
    private String text;
    private Long integer;
    @JsonProperty("boolean")
    private Boolean booleanValue;
    private OffsetDateTime instant;
    private String enumValue;
    private TimeRange timeRange;
    private PreviewRefVO reference;
    private List<SlotValue> slots;
}
