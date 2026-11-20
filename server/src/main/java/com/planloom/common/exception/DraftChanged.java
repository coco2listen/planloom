package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.audit.model.enums.LastChange;
import java.time.OffsetDateTime;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * 草稿身份或版本发生变化后需重新审核的依据。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
        "currentDraftId", "currentDraftVersion", "lastChange", "latestAiRevisionAt", "requestedDraftId", "requestedDraftStatus"
})
public record DraftChanged(
        @JsonInclude(JsonInclude.Include.ALWAYS) String requestedDraftId,
        @JsonInclude(JsonInclude.Include.ALWAYS) RequestedDraftStatusEnum requestedDraftStatus,
        @JsonInclude(JsonInclude.Include.ALWAYS) String currentDraftId,
        @JsonInclude(JsonInclude.Include.ALWAYS) Long currentDraftVersion,
        LastChange lastChange,
        JsonNullable<OffsetDateTime> latestAiRevisionAt) {

    /**
     * 请求所指草稿在检测到冲突时的状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum RequestedDraftStatusEnum {
        /** 草稿仍可审核，但内容或版本已经发生变化。 */
        ACTIVE,
        /** 草稿已发布为正式计划。 */
        PUBLISHED,
        /** 草稿已被拒绝。 */
        REJECTED
    }
}
