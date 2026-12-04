package com.planloom.audit.model.enums;

import com.planloom.common.exception.FieldValueType;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 历史公开业务字段及允许的值类型，声明顺序与契约一致。
 *
 * @author silas
 * @since 2026-11-21
 */
public enum HistoryField {
    /** 对应 name 修订。 */
    NAME("name", FieldValueType.TEXT),
    /** 对应 description 修订。 */
    DESCRIPTION("description", FieldValueType.TEXT),
    /** 对应 currentLevel 修订。 */
    CURRENT_LEVEL("currentLevel", FieldValueType.TEXT),
    /** 对应 expectedOutcome 修订。 */
    EXPECTED_OUTCOME("expectedOutcome", FieldValueType.TEXT),
    /** 对应 completionCriteria 修订。 */
    COMPLETION_CRITERIA("completionCriteria", FieldValueType.TEXT),
    /** 对应 deadlineDate 修订。 */
    DEADLINE_DATE("deadlineDate", FieldValueType.DATE),
    /** 对应 resourceLimits 修订。 */
    RESOURCE_LIMITS("resourceLimits", FieldValueType.TEXT),
    /** 对应 priority 修订。 */
    PRIORITY("priority", FieldValueType.ENUM),
    /** 对应 nature 修订。 */
    NATURE("nature", FieldValueType.ENUM),
    /** 对应 progressNote 修订。 */
    PROGRESS_NOTE("progressNote", FieldValueType.TEXT),
    /** 对应 recentFocus 修订。 */
    RECENT_FOCUS("recentFocus", FieldValueType.BOOLEAN),
    /** 对应 status 修订。 */
    STATUS("status", FieldValueType.ENUM),
    /** 对应 archivedAt 修订。 */
    ARCHIVED("archivedAt", FieldValueType.BOOLEAN),
    /** 对应 route 修订。 */
    ROUTE("route", FieldValueType.ROUTE),
    /** 对应 phase 修订。 */
    PHASE("phase", FieldValueType.REFERENCE),
    /** 对应 expectedDate 修订。 */
    EXPECTED_DATE("expectedDate", FieldValueType.DATE),
    /** 对应 content 修订。 */
    CONTENT("content", FieldValueType.TEXT),
    /** 对应 referencedMilestone 修订。 */
    REFERENCED_MILESTONE("referencedMilestone", FieldValueType.REFERENCE),
    /** 对应 retired 修订。 */
    RETIRED("retired", FieldValueType.BOOLEAN),
    /** 对应 evidence 修订。 */
    EVIDENCE("evidence", FieldValueType.EVIDENCE),
    /** 对应 activityTag 修订。 */
    ACTIVITY_TAG("activityTag", FieldValueType.REFERENCE),
    /** 对应 dueDate 修订。 */
    DUE_DATE("dueDate", FieldValueType.DATE),
    /** 对应 estimatedMinutes 修订。 */
    ESTIMATED_MINUTES("estimatedMinutes", FieldValueType.INTEGER),
    /** 对应 executionScope 修订。 */
    EXECUTION_SCOPE("executionScope", FieldValueType.TEXT),
    /** 对应任务备注修订。 */
    TASK_NOTE("taskNote", FieldValueType.TASK_NOTE),
    /** 集合新增的来源任务关联。 */
    LINKED_TASK("linkedTask", FieldValueType.REFERENCE),
    /** 条目实际处理记录标识。 */
    ITEM_PROCESSING("itemProcessing", FieldValueType.TEXT),
    /** 对应 waitingFor 修订。 */
    WAITING_FOR("waitingFor", FieldValueType.TEXT),
    /** 对应 materials 修订。 */
    MATERIALS("materials", FieldValueType.TEXT),
    /** 对应 steps 修订。 */
    STEPS("steps", FieldValueType.TEXT),
    /** 对应 needsReview 修订。 */
    NEEDS_REVIEW("needsReview", FieldValueType.BOOLEAN),
    /** 对应 parent 修订。 */
    PARENT("parent", FieldValueType.REFERENCE),
    /** 对应 attributions 修订。 */
    ATTRIBUTIONS("attributions", FieldValueType.REFERENCE_LIST),
    /** 对应 dependencies 修订。 */
    DEPENDENCIES("dependencies", FieldValueType.DEPENDENCY_LIST),
    /** 对应 attributionCorrection 修订。 */
    ATTRIBUTION_CORRECTION("attributionCorrection", FieldValueType.ATTRIBUTION_CORRECTION),
    /** 对应 body 修订。 */
    BODY("body", FieldValueType.TEXT),
    /** 对应 scope 修订。 */
    SCOPE("scope", FieldValueType.RULE_SCOPE),
    /** 对应 question 修订。 */
    QUESTION("question", FieldValueType.TEXT),
    /** 对应 conclusion 修订。 */
    CONCLUSION("conclusion", FieldValueType.TEXT),
    /** 对应 links 修订。 */
    LINKS("links", FieldValueType.REFERENCE_LIST),
    /** 对应 dependsOn 修订。 */
    DEPENDS_ON("dependsOn", FieldValueType.REFERENCE_LIST),
    /** 对应 colorKey 修订。 */
    COLOR_KEY("colorKey", FieldValueType.ENUM),
    /** 对应 includeInPlan 修订。 */
    INCLUDE_IN_PLAN("includeInPlan", FieldValueType.BOOLEAN),
    /** 对应 disabled 修订。 */
    DISABLED("disabled", FieldValueType.BOOLEAN),
    /** 对应 businessDate 修订。 */
    BUSINESS_DATE("businessDate", FieldValueType.DATE),
    /** 对应 slots 修订。 */
    SLOTS("slots", FieldValueType.SCHEDULE_SLOTS),
    /** 对应 baseBusinessDate 修订。 */
    BASE_BUSINESS_DATE("baseBusinessDate", FieldValueType.DATE),
    /** 对应 round1Days 修订。 */
    ROUND_1_DAYS("round1Days", FieldValueType.INTEGER),
    /** 对应 round2Days 修订。 */
    ROUND_2_DAYS("round2Days", FieldValueType.INTEGER),
    /** 对应 round3Days 修订。 */
    ROUND_3_DAYS("round3Days", FieldValueType.INTEGER),
    /** 对应 round4Days 修订。 */
    ROUND_4_DAYS("round4Days", FieldValueType.INTEGER),
    /** 对应 round5Days 修订。 */
    ROUND_5_DAYS("round5Days", FieldValueType.INTEGER),
    /** 对应第六轮及以后轮次的间隔修订。 */
    ROUND_DAYS("roundDays", FieldValueType.INTEGER),
    /** 用户实际学完的主题。 */
    LEARNING_TOPIC("learningTopic", FieldValueType.TEXT),
    /** 用户提供的学习内容。 */
    LEARNING_CONTENT("learningContent", FieldValueType.TEXT),
    /** 当前序列的总轮次。 */
    REVIEW_ROUND_COUNT("reviewRoundCount", FieldValueType.INTEGER),
    /** 对应 reviewPass 修订。 */
    REVIEW_PASS("reviewPass", FieldValueType.REVIEW_PASS),
    /** 对应 focusMinutes 修订。 */
    FOCUS_MINUTES("focusMinutes", FieldValueType.INTEGER),
    /** 对应 restMinutes 修订。 */
    REST_MINUTES("restMinutes", FieldValueType.INTEGER),
    /** 对应 requireOnTimeRest 修订。 */
    REQUIRE_ON_TIME_REST("requireOnTimeRest", FieldValueType.BOOLEAN),
    /** 对应 researchAdviceEnabled 修订。 */
    RESEARCH_ADVICE_ENABLED("researchAdviceEnabled", FieldValueType.BOOLEAN);

    private static final Map<String, HistoryField> STORAGE_FIELDS = Arrays.stream(values())
        .collect(Collectors.toUnmodifiableMap(field -> field.storageName, field -> field));

    /** 按实际轮次保存在审计表中的间隔字段。 */
    private static final Pattern ROUND_INTERVAL = Pattern.compile("round([1-9][0-9]{0,9})Days");

    private final String storageName;
    private final FieldValueType valueType;

    HistoryField(String storageName, FieldValueType valueType) {
        this.storageName = storageName;
        this.valueType = valueType;
    }

    public static HistoryField stored(String field) {
        HistoryField known = STORAGE_FIELDS.get(field);
        return known == null && extendedRound(field) != null ? ROUND_DAYS : known;
    }

    /**
     * 从按轮保存的字段名中读取第六轮或以后的轮次。
     *
     * @param field 持久化字段名
     * @return 扩展轮次，其他字段返回 {@code null}
     */
    public static Integer extendedRound(String field) {
        var match = ROUND_INTERVAL.matcher(field);
        if (!match.matches()) {
            return null;
        }
        long round = Long.parseLong(match.group(1));
        return round >= 6 && round <= Integer.MAX_VALUE ? (int)round : null;
    }

    public static List<String> storageNames() {
        return Arrays.stream(values()).filter(field -> field != ROUND_DAYS).map(field -> field.storageName).toList();
    }

    public FieldValueType valueType() {
        return valueType;
    }
}
