package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.common.model.enums.TimeRange;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

/**
 * 版本冲突中按类型填写的字段值。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"type"})
@Getter
@RequiredArgsConstructor(access = AccessLevel.PRIVATE)
public final class FieldValue {
    private final FieldValueType type;
    private String text;
    private Long integer;
    @JsonProperty("boolean")
    private Boolean booleanValue;
    private LocalDate date;
    private OffsetDateTime instant;
    private String enumValue;
    private TimeRange timeRange;
    private PreviewRefVO reference;
    private List<SlotValue> slots;
    private List<DependencyValue> dependencies;
    private List<PreviewRefVO> references;
    private RouteValue route;

    public static FieldValue text(String text) {
        FieldValue value = new FieldValue(FieldValueType.TEXT);
        value.text = text;
        return value;
    }

    public static FieldValue integer(long integer) {
        FieldValue value = new FieldValue(FieldValueType.INTEGER);
        value.integer = integer;
        return value;
    }

    public static FieldValue bool(boolean flag) {
        FieldValue value = new FieldValue(FieldValueType.BOOLEAN);
        value.booleanValue = flag;
        return value;
    }

    public static FieldValue date(LocalDate date) {
        FieldValue value = new FieldValue(FieldValueType.DATE);
        value.date = date;
        return value;
    }

    public static FieldValue instant(OffsetDateTime instant) {
        FieldValue value = new FieldValue(FieldValueType.INSTANT);
        value.instant = instant;
        return value;
    }

    public static FieldValue enumValue(String enumValue) {
        FieldValue value = new FieldValue(FieldValueType.ENUM);
        value.enumValue = enumValue;
        return value;
    }

    public static FieldValue timeRange(TimeRange timeRange) {
        FieldValue value = new FieldValue(FieldValueType.TIME_RANGE);
        value.timeRange = timeRange;
        return value;
    }

    public static FieldValue reference(PreviewRefVO reference) {
        FieldValue value = new FieldValue(FieldValueType.REFERENCE);
        value.reference = reference;
        return value;
    }

    public static FieldValue dependencies(List<DependencyValue> dependencies) {
        FieldValue value = new FieldValue(FieldValueType.DEPENDENCY_LIST);
        value.dependencies = dependencies;
        return value;
    }

    public static FieldValue references(List<PreviewRefVO> references) {
        FieldValue value = new FieldValue(FieldValueType.REFERENCE_LIST);
        value.references = references;
        return value;
    }

    public static FieldValue route(RouteValue route) {
        FieldValue value = new FieldValue(FieldValueType.ROUTE);
        value.route = route;
        return value;
    }

    /**
     * 版本冲突中的依赖及记录的原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record DependencyValue(PreviewRefVO task, @JsonInclude(JsonInclude.Include.ALWAYS) String unmetReason) {
    }

    public record RouteValue(List<PreviewRefVO> phases, List<RoutePrecedenceValue> precedences) {
    }

    public record RoutePrecedenceValue(PreviewRefVO predecessor, PreviewRefVO successor) {
    }

    public static FieldValue scheduleSlots(List<SlotValue> slots) {
        FieldValue value = new FieldValue(FieldValueType.SCHEDULE_SLOTS);
        value.slots = slots;
        return value;
    }
}
