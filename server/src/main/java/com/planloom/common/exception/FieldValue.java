package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.execution.model.vo.DispositionVO;
import com.planloom.task.model.enums.TaskNoteKind;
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
    private DispositionVO disposition;
    private PreviewRefVO reference;
    private List<SlotValue> slots;
    private List<DependencyValue> dependencies;
    private List<PreviewRefVO> references;
    private RouteValue route;
    private RuleScopeValue ruleScope;
    private EvidenceValue evidence;
    private AttributionCorrectionValue attributionCorrection;
    private ReviewPassValue reviewPass;
    private TaskNoteValue taskNote;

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

    /**
     * @param disposition 按执行承载记录返回的处置意愿
     * @return 类型化的处置意愿字段值
     */
    public static FieldValue disposition(DispositionVO disposition) {
        FieldValue value = new FieldValue(FieldValueType.DISPOSITION);
        value.disposition = disposition;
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

    /** 规则适用范围的结构化历史值。 */
    public record RuleScopeValue(List<PreviewRefVO> goals,
        @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate dateFrom,
        @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate dateTo) {
    }

    /** 成果证明的结构化历史值。 */
    public record EvidenceValue(PreviewRefVO evidence, String content,
        @JsonInclude(JsonInclude.Include.ALWAYS) String linkUrl,
        @JsonInclude(JsonInclude.Include.ALWAYS) String localPath,
        @JsonInclude(JsonInclude.Include.ALWAYS) PreviewRefVO task) {
    }

    /** 已执行的历史归属更正。 */
    public record AttributionCorrectionValue(PreviewRefVO task, LocalDate dateFrom, LocalDate dateTo,
        PreviewRefVO fromGoal, @JsonInclude(JsonInclude.Include.ALWAYS) PreviewRefVO toGoal) {
    }

    /** 复习轮次达标事实。 */
    public record ReviewPassValue(int roundNo, LocalDate completionBusinessDate, PreviewRefVO carrier,
        @JsonInclude(JsonInclude.Include.NON_NULL) String confirmedOperationId) {
    }

    public static FieldValue ruleScope(RuleScopeValue scope) {
        FieldValue value = new FieldValue(FieldValueType.RULE_SCOPE);
        value.ruleScope = scope;
        return value;
    }

    public static FieldValue evidence(EvidenceValue evidence) {
        FieldValue value = new FieldValue(FieldValueType.EVIDENCE);
        value.evidence = evidence;
        return value;
    }

    public static FieldValue attributionCorrection(AttributionCorrectionValue correction) {
        FieldValue value = new FieldValue(FieldValueType.ATTRIBUTION_CORRECTION);
        value.attributionCorrection = correction;
        return value;
    }

    public static FieldValue reviewPass(ReviewPassValue reviewPass) {
        FieldValue value = new FieldValue(FieldValueType.REVIEW_PASS);
        value.reviewPass = reviewPass;
        return value;
    }

    /** 备注历史保留明确的任务内范围与种类。 */
    public record TaskNoteValue(@JsonInclude(JsonInclude.Include.ALWAYS) String stageName, TaskNoteKind kind,
        String content) {
    }

    public static FieldValue taskNote(TaskNoteValue note) {
        FieldValue value = new FieldValue(FieldValueType.TASK_NOTE);
        value.taskNote = note;
        return value;
    }

    public static FieldValue scheduleSlots(List<SlotValue> slots) {
        FieldValue value = new FieldValue(FieldValueType.SCHEDULE_SLOTS);
        value.slots = slots;
        return value;
    }
}
