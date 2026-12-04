package com.planloom.audit.converter;

import com.planloom.audit.mapper.EntityHistoryMapper.EvidenceRow;
import com.planloom.audit.model.enums.HistoryField;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValue.TaskNoteValue;
import com.planloom.task.model.enums.TaskNoteKind;
import com.planloom.common.exception.FieldValue.DependencyValue;
import com.planloom.common.exception.FieldValue.EvidenceValue;
import com.planloom.common.exception.FieldValue.RoutePrecedenceValue;
import com.planloom.common.exception.FieldValue.RouteValue;
import com.planloom.common.exception.FieldValue.RuleScopeValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.SlotValue;
import java.time.LocalDate;
import java.util.List;
import java.util.function.BiFunction;
import java.util.function.LongFunction;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 解码已持久化的修订字段。引用的名称与隐私状态由批量读取结果提供。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
public class HistoryValueConverter {
    private final ObjectMapper json;

    /**
     * 按历史字段把持久化值转换为公共的类型化字段块。
     *
     * @param field 字段类型
     * @param serialized 修订的持久化 JSON
     * @param references 批量解析的引用
     * @param evidence 批量解析的证明
     * @return 合规的字段块，或空值
     */
    public FieldValue value(HistoryField field, String serialized,
        BiFunction<RefTargetType, Long, PreviewRefVO> references,
        LongFunction<EvidenceRow> evidence) {
        JsonNode stored = serialized == null ? null : json.readTree(serialized);
        if (field == HistoryField.ARCHIVED) {
            return FieldValue.bool(
                stored != null && !stored.isNull() && (!stored.isBoolean() || stored.asBoolean()));
        }
        if (stored == null) {
            return null;
        }
        if (stored.isNull()) {
            return null;
        }
        return switch (field.valueType()) {
            case TEXT -> FieldValue.text(stored.asString());
            case TASK_NOTE -> FieldValue.taskNote(new TaskNoteValue(textOrNull(stored.path("stageName")),
                TaskNoteKind.valueOf(stored.path("kind").asString()), stored.path("content").asString()));
            case INTEGER -> FieldValue.integer(stored.asLong());
            case BOOLEAN -> FieldValue.bool(stored.asBoolean());
            case DATE -> FieldValue.date(LocalDate.parse(stored.asString()));
            case ENUM -> FieldValue.enumValue(stored.asString());
            case REFERENCE -> FieldValue.reference(ref(referenceType(field), stored, references));
            case REFERENCE_LIST -> FieldValue.references(referenceList(field, stored, references));
            case DEPENDENCY_LIST -> FieldValue.dependencies(stored.valueStream()
                .map(row -> new DependencyValue(
                    ref(RefTargetType.TASK, row.path("dependsOnTaskId"), references),
                    textOrNull(row.path("unmetReason"))))
                .toList());
            case ROUTE -> FieldValue.route(route(stored, references));
            case RULE_SCOPE -> FieldValue.ruleScope(new RuleScopeValue(
                stored.path("goalIds").valueStream().map(goal -> ref(RefTargetType.GOAL, goal, references)).toList(),
                dateOrNull(stored.path("dateFrom")), dateOrNull(stored.path("dateTo"))));
            case EVIDENCE -> evidence(stored, references, evidence);
            case SCHEDULE_SLOTS ->
                FieldValue.scheduleSlots(stored.valueStream().map(slot -> slot(slot, references))
                    .toList());
            default -> throw new IllegalArgumentException("该历史值必须从业务事实读取：" + field);
        };
    }

    private static FieldValue evidence(JsonNode value, BiFunction<RefTargetType, Long, PreviewRefVO> references,
        LongFunction<EvidenceRow> evidence) {
        PreviewRefVO reference = ref(RefTargetType.OUTCOME_EVIDENCE, value, references);
        EvidenceRow row = evidence.apply(Long.parseLong(reference.id()));
        if (row == null || reference.deleted()) {
            return null;
        }
        PreviewRefVO task = row.taskId() == null ? null : references.apply(RefTargetType.TASK, row.taskId());
        return FieldValue.evidence(
            new EvidenceValue(reference, row.content(), row.linkUrl(), row.localPath(), task));
    }

    private static SlotValue slot(JsonNode source, BiFunction<RefTargetType, Long, PreviewRefVO> references) {
        boolean anchoredStart =
            source.path("anchoredStart").asBoolean(false) || textOrNull(source.path("startLocal")) == null;
        boolean anchoredEnd =
            source.path("anchoredEnd").asBoolean(false) || textOrNull(source.path("endLocal")) == null;
        return new SlotValue(source.path("startLocal").asString(""), source.path("endLocal").asString(""),
            anchoredStart, anchoredEnd, ref(RefTargetType.ACTIVITY_TAG, source.path("activityTagId"), references));
    }

    private static RouteValue route(JsonNode value, BiFunction<RefTargetType, Long, PreviewRefVO> references) {
        return new RouteValue(
            value.path("phases").valueStream().map(phase -> ref(RefTargetType.PHASE, phase, references))
                .toList(),
            value.path("precedences").valueStream().map(edge -> new RoutePrecedenceValue(
                ref(RefTargetType.PHASE, edge.path("predecessor"), references),
                ref(RefTargetType.PHASE, edge.path("successor"), references))).toList());
    }

    private static RefTargetType referenceType(HistoryField field) {
        return switch (field) {
            case PARENT, LINKED_TASK -> RefTargetType.TASK;
            case PHASE -> RefTargetType.PHASE;
            case REFERENCED_MILESTONE -> RefTargetType.MILESTONE;
            case ACTIVITY_TAG -> RefTargetType.ACTIVITY_TAG;
            default -> throw new IllegalArgumentException("无引用类型：" + field);
        };
    }

    private static List<PreviewRefVO> referenceList(HistoryField field, JsonNode value,
        BiFunction<RefTargetType, Long, PreviewRefVO> references) {
        return switch (field) {
            case LINKS -> value.valueStream().map(row -> ref(RefTargetType.valueOf(row.path("targetType").asString()),
                row.path("targetId"), references)).toList();
            case DEPENDS_ON -> value.valueStream().map(row -> ref(RefTargetType.DECISION, row, references)).toList();
            case ATTRIBUTIONS -> value.valueStream().flatMap(row -> Stream.of(
                ref(RefTargetType.GOAL, row.path("goalId"), references),
                ref(RefTargetType.PHASE, row.path("phaseId"), references),
                ref(RefTargetType.MILESTONE, row.path("milestoneId"), references)))
                .filter(java.util.Objects::nonNull).distinct().toList();
            default -> throw new IllegalArgumentException("无引用列表类型：" + field);
        };
    }

    private static PreviewRefVO ref(RefTargetType type, JsonNode value,
        BiFunction<RefTargetType, Long, PreviewRefVO> references) {
        JsonNode id = value.isObject() ? value.path("id") : value;
        return id.isMissingNode() || id.isNull() ? null : references.apply(type, Long.valueOf(id.asString()));
    }

    private static String textOrNull(JsonNode value) {
        return value.isMissingNode() || value.isNull() ? null : value.asString();
    }

    private static LocalDate dateOrNull(JsonNode value) {
        String text = textOrNull(value);
        return text == null ? null : LocalDate.parse(text);
    }
}
