package com.planloom.goal.converter;

import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValue.RoutePrecedenceValue;
import com.planloom.common.exception.FieldValue.RouteValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper.ConditionRow;
import com.planloom.goal.mapper.GoalMapper.HistoryRow;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.vo.GoalHistoryEntryVO;
import com.planloom.goal.model.vo.GoalHistoryEntryVO.FieldChangeVO;
import com.planloom.goal.model.vo.GoalHistoryEntryVO.Deletion;
import com.planloom.goal.model.vo.GoalHistoryEntryVO.HistoryProposalVO;
import com.planloom.goal.model.vo.GoalHistoryEntryVO.HistoryViaPendingChangeVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 将目标详情中的近期普通写入转换为按操作分组的字段修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
@RequiredArgsConstructor
public class GoalHistoryConverter {
    private static final String PHASES = "phases";
    private static final String PRECEDENCES = "precedences";
    /** 阶段永久删除操作。 */
    private static final String DELETE_PHASE = "DELETE_PHASE";
    /** 里程碑永久删除操作。 */
    private static final String DELETE_MILESTONE = "DELETE_MILESTONE";

    private final ObjectMapper json;

    /**
     * 保留查询的时间顺序并按契约标记每条操作的主要对象。
     *
     * @param goal 目标
     * @param phases 当前所属阶段
     * @param milestones 当前所属里程碑
     * @param history 近期操作的修订行
     * @return 用于详情页的近期操作
     */
    public List<GoalHistoryEntryVO> recent(Goal goal, List<Phase> phases, List<Milestone> milestones,
        List<ConditionRow> conditions, List<HistoryRow> history) {
        Map<Long, PreviewRefVO> subjects = HashMap.newHashMap(1 + phases.size() + milestones.size());
        PreviewRefVO goalRef = ref(RefTargetType.GOAL, goal.id(), goal.name());
        subjects.put(goal.id(), goalRef);
        phases.forEach(phase -> subjects.put(phase.id(), ref(RefTargetType.PHASE, phase.id(), phase.name())));
        milestones.forEach(
            milestone -> subjects.put(milestone.id(), ref(RefTargetType.MILESTONE, milestone.id(), milestone.name())));
        conditions
            .forEach(row -> subjects.put(row.id(), ref(RefTargetType.OUTCOME_CONDITION, row.id(), row.content())));
        Map<Long, List<HistoryRow>> operations = history.stream().collect(Collectors.groupingBy(
            HistoryRow::operationId, LinkedHashMap::new, Collectors.toList()));
        return operations.values().stream().limit(2).map(rows -> operation(goalRef, subjects, rows)).toList();
    }

    private GoalHistoryEntryVO operation(PreviewRefVO goal, Map<Long, PreviewRefVO> subjects, List<HistoryRow> rows) {
        HistoryRow first = rows.getFirst();
        if (DELETE_PHASE.equals(first.operationType()) || DELETE_MILESTONE.equals(first.operationType())) {
            HistoryRow deleted = rows.stream().filter(row -> row.field() == null
                && ("PHASE".equals(row.entityType()) || "MILESTONE".equals(row.entityType())))
                .findFirst().orElse(null);
            if (deleted != null) {
                PreviewRefVO subject = new PreviewRefVO(RefTargetType.valueOf(deleted.entityType()),
                    Long.toString(deleted.entityId()), null, true);
                return new GoalHistoryEntryVO(Long.toString(first.operationId()),
                    Instant.ofEpochMilli(first.occurredAt()), first.channel(), first.clientLabel(),
                    first.operationType(),
                    subject, List.of(), null, null, Deletion.PERMANENT, null);
            }
        }
        RefTargetType type = switch (first.operationType()) {
            case "CREATE_PHASE", "UPDATE_PHASE", "UPDATE_PHASE_INFO" -> RefTargetType.PHASE;
            case "CREATE_MILESTONE", "UPDATE_MILESTONE", "UPDATE_MILESTONE_INFO", "PAUSE_MILESTONE", "RESUME_MILESTONE",
                "CANCEL_MILESTONE", "ACHIEVE_MILESTONE", "UNDO_MILESTONE_ACHIEVEMENT" -> RefTargetType.MILESTONE;
            case "RECORD_OUTCOME_EVIDENCE", "WITHDRAW_OUTCOME_EVIDENCE" -> RefTargetType.OUTCOME_CONDITION;
            default -> RefTargetType.GOAL;
        };
        PreviewRefVO main = rows.stream().map(row -> subjects.get(row.entityId()))
            .filter(ref -> ref.type() == type).findFirst().orElse(goal);
        HistoryProposalVO proposal = first.proposalStatus() == null ? null : new HistoryProposalVO(
            first.pendingId().toString(), first.changeType(), first.proposalStatus(),
            first.resolvedAt() == null ? null : Instant.ofEpochMilli(first.resolvedAt()));
        HistoryViaPendingChangeVO via = first.proposedAt() == null ? null : new HistoryViaPendingChangeVO(
            first.pendingId().toString(), first.changeType(), Instant.ofEpochMilli(first.proposedAt()),
            first.proposedChannel(), first.proposedLabel());
        List<FieldChangeVO> changes = rows.stream()
            .filter(row -> row.field() != null && HistoryField.byStorageName(row.field()) != null)
            .sorted(Comparator.comparing(HistoryRow::entityType).thenComparingLong(HistoryRow::entityId)
                .thenComparing(row -> HistoryField.byStorageName(row.field())))
            .map(row -> {
                HistoryField field = HistoryField.byStorageName(row.field());
                return new FieldChangeVO(subjects.get(row.entityId()), field.name(),
                    value(field, row.oldValue(), subjects), value(field, row.newValue(), subjects), false);
            }).toList();
        return new GoalHistoryEntryVO(Long.toString(first.operationId()), Instant.ofEpochMilli(first.occurredAt()),
            first.channel(), first.clientLabel(), first.operationType(), main, changes, via, proposal, null, null);
    }

    private FieldValue value(HistoryField field, String stored, Map<Long, PreviewRefVO> subjects) {
        if (field == HistoryField.ARCHIVED) {
            return FieldValue.bool(stored != null);
        }
        if (stored == null) {
            return null;
        }
        JsonNode value = json.readTree(stored);
        return switch (field) {
            case PRIORITY, STATUS -> FieldValue.enumValue(value.asString());
            case DEADLINE_DATE, EXPECTED_DATE -> FieldValue.date(LocalDate.parse(value.asString()));
            case PHASE -> FieldValue.reference(resolve(RefTargetType.PHASE, value, subjects));
            case ROUTE -> FieldValue.route(route(value, subjects));
            default -> FieldValue.text(value.asString());
        };
    }

    private static RouteValue route(JsonNode value, Map<Long, PreviewRefVO> subjects) {
        List<PreviewRefVO> phases = new ArrayList<>();
        for (JsonNode phase : value.path(PHASES)) {
            phases.add(resolve(RefTargetType.PHASE, phase, subjects));
        }
        List<RoutePrecedenceValue> precedences = new ArrayList<>();
        for (JsonNode edge : value.path(PRECEDENCES)) {
            precedences.add(new RoutePrecedenceValue(resolve(RefTargetType.PHASE, edge.path("predecessor"), subjects),
                resolve(RefTargetType.PHASE, edge.path("successor"), subjects)));
        }
        return new RouteValue(phases, precedences);
    }

    private static PreviewRefVO resolve(RefTargetType type, JsonNode stored, Map<Long, PreviewRefVO> subjects) {
        // 初始版本也可读回早期保存的完整引用，显示时始终重新解析名称。
        String id = stored.isObject() ? stored.path("id").asString() : stored.asString();
        return subjects.getOrDefault(Long.valueOf(id), new PreviewRefVO(type, id, null, true));
    }

    private static PreviewRefVO ref(RefTargetType type, long id, String name) {
        return new PreviewRefVO(type, Long.toString(id), name, false);
    }

    /** 常规目标写入中可展示的历史字段，顺序与契约一致。 */
    private enum HistoryField {
        /** 名称。 */
        NAME("name"),
        /** 说明。 */
        DESCRIPTION("description"),
        /** 当前水平。 */
        CURRENT_LEVEL("currentLevel"),
        /** 期望成果。 */
        EXPECTED_OUTCOME("expectedOutcome"),
        /** 完成标准。 */
        COMPLETION_CRITERIA("completionCriteria"),
        /** 截止日期。 */
        DEADLINE_DATE("deadlineDate"),
        /** 资源限制。 */
        RESOURCE_LIMITS("resourceLimits"),
        /** 优先级。 */
        PRIORITY("priority"),
        /** 状态。 */
        STATUS("status"),
        /** 归档标记。 */
        ARCHIVED("archivedAt"),
        /** 阶段路线。 */
        ROUTE("route"),
        /** 所属阶段。 */
        PHASE("phase"),
        /** 预计日期。 */
        EXPECTED_DATE("expectedDate");

        private static final Map<String, HistoryField> STORAGE_NAMES = List.of(values()).stream()
            .collect(Collectors.toUnmodifiableMap(field -> field.storageName, field -> field));
        private final String storageName;

        HistoryField(String storageName) {
            this.storageName = storageName;
        }

        static HistoryField byStorageName(String name) {
            return STORAGE_NAMES.get(name);
        }
    }
}
