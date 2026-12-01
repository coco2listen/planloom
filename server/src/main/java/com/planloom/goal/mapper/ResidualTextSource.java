package com.planloom.goal.mapper;

import cn.hutool.core.util.StrUtil;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.Getter;

/**
 * 删除预览中保留自由文本的业务来源，以及当前记录与历史修订共用的字段名。
 *
 * @author silas
 * @since 2026-12-01
 */
@Getter
public enum ResidualTextSource {
    /** 目标。 */
    GOAL("name", "description", "currentLevel", "expectedOutcome", "completionCriteria", "resourceLimits"),
    /** 阶段。 */
    PHASE("name", "description"),
    /** 里程碑。 */
    MILESTONE("name", "description"),
    /** 任务。 */
    TASK("name", "description", "completionCriteria", "executionScope", "materials", "steps"),
    /** 决策。 */
    DECISION("question", "conclusion"),
    /** 草稿。 */
    DRAFT("rejectedReason"),
    /** 草稿修订。 */
    DRAFT_REVISION("aiSummary"),
    /** 草稿修订项。 */
    DRAFT_REVISION_ITEM("aiReason", "lifeTitle"),
    /** 正式计划版本项。 */
    PLAN_VERSION_ITEM("lifeTitle"),
    /** 草稿修订中的未排程任务。 */
    DRAFT_REVISION_UNSCHEDULED("reason"),
    /** 待确认提议。 */
    PENDING_CHANGE("aiNote", "rejectReason"),
    /** 规则。 */
    RULE("body"),
    /** 计划项执行。 */
    PLAN_ITEM_EXECUTION("note", "executionPosition", "issue"),
    /** 计划外活动。 */
    UNPLANNED_ACTIVITY("name", "note", "executionPosition", "issue"),
    /** 成果条件。 */
    OUTCOME_CONDITION("content"),
    /** 成果证明。 */
    OUTCOME_EVIDENCE("content", "linkUrl", "localPath");

    private final String table;
    private final String objectMembers;
    private final List<String> fields;

    ResidualTextSource(String... fields) {
        table = name().toLowerCase(Locale.ROOT);
        this.fields = List.of(fields);
        // 仅从枚举的固定字段构造列清单；被搜索的名称和排除标识始终通过 JDBC 绑定。
        objectMembers = this.fields.stream().map(field -> "'" + field + "', t." + StrUtil.toUnderlineCase(field))
            .collect(Collectors.joining(", "));
    }

    public String getEntityColumn() {
        return switch (this) {
            case DRAFT_REVISION_ITEM, PLAN_VERSION_ITEM, PLAN_ITEM_EXECUTION -> "plan_item_id";
            case DRAFT_REVISION_UNSCHEDULED -> "task_id";
            default -> "id";
        };
    }

    public String getOccurrenceColumn() {
        return switch (this) {
            case DRAFT_REVISION_ITEM, DRAFT_REVISION_UNSCHEDULED -> "draft_revision_id";
            case PLAN_VERSION_ITEM -> "plan_version_id";
            default -> getEntityColumn();
        };
    }

    /** 旧的计划项修订使用过两种类型名。正式计划版本项的生活标题只存在于版本快照中。 */
    public static List<List<String>> revisionFields() {
        return Arrays.stream(values()).filter(source -> source != PLAN_VERSION_ITEM)
            .flatMap(source -> source.fields.stream().flatMap(field -> source == PLAN_ITEM_EXECUTION
                ? Stream.of(List.of(source.name(), field), List.of("PLAN_ITEM", field))
                : Stream.of(List.of(source.name(), field))))
            .toList();
    }
}
