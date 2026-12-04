package com.planloom.audit;

import com.planloom.audit.model.enums.HistoryField;
import java.util.Arrays;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * 对照已评审契约锁定公开历史字段的顺序及对应类型。
 *
 * @author silas
 * @since 2026-11-21
 */
class HistoryFieldMappingTest {
    @Test
    void publishedFieldsFollowContractOrderAndValueBlocks() {
        String observed = Arrays.stream(HistoryField.values()).map(field -> field.name() + " " + field.valueType())
            .collect(Collectors.joining("\n", "", "\n"));
        assertThat(observed).isEqualTo("""
            NAME TEXT
            DESCRIPTION TEXT
            CURRENT_LEVEL TEXT
            EXPECTED_OUTCOME TEXT
            COMPLETION_CRITERIA TEXT
            DEADLINE_DATE DATE
            RESOURCE_LIMITS TEXT
            PRIORITY ENUM
            NATURE ENUM
            PROGRESS_NOTE TEXT
            RECENT_FOCUS BOOLEAN
            STATUS ENUM
            ARCHIVED BOOLEAN
            ROUTE ROUTE
            PHASE REFERENCE
            EXPECTED_DATE DATE
            CONTENT TEXT
            REFERENCED_MILESTONE REFERENCE
            RETIRED BOOLEAN
            EVIDENCE EVIDENCE
            ACTIVITY_TAG REFERENCE
            DUE_DATE DATE
            ESTIMATED_MINUTES INTEGER
            EXECUTION_SCOPE TEXT
            TASK_NOTE TASK_NOTE
            LINKED_TASK REFERENCE
            ITEM_PROCESSING TEXT
            WAITING_FOR TEXT
            MATERIALS TEXT
            STEPS TEXT
            NEEDS_REVIEW BOOLEAN
            PARENT REFERENCE
            ATTRIBUTIONS REFERENCE_LIST
            DEPENDENCIES DEPENDENCY_LIST
            ATTRIBUTION_CORRECTION ATTRIBUTION_CORRECTION
            BODY TEXT
            SCOPE RULE_SCOPE
            QUESTION TEXT
            CONCLUSION TEXT
            LINKS REFERENCE_LIST
            DEPENDS_ON REFERENCE_LIST
            COLOR_KEY ENUM
            INCLUDE_IN_PLAN BOOLEAN
            DISABLED BOOLEAN
            BUSINESS_DATE DATE
            SLOTS SCHEDULE_SLOTS
            BASE_BUSINESS_DATE DATE
            ROUND_1_DAYS INTEGER
            ROUND_2_DAYS INTEGER
            ROUND_3_DAYS INTEGER
            ROUND_4_DAYS INTEGER
            ROUND_5_DAYS INTEGER
            ROUND_DAYS INTEGER
            LEARNING_TOPIC TEXT
            LEARNING_CONTENT TEXT
            REVIEW_ROUND_COUNT INTEGER
            REVIEW_PASS REVIEW_PASS
            FOCUS_MINUTES INTEGER
            REST_MINUTES INTEGER
            REQUIRE_ON_TIME_REST BOOLEAN
            RESEARCH_ADVICE_ENABLED BOOLEAN
            """);
    }
}
