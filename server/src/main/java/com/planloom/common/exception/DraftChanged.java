package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.audit.model.enums.LastChange;
import java.time.OffsetDateTime;
import org.openapitools.jackson.nullable.JsonNullable;

/** 草稿身份或版本发生变化后需重新审核的依据。 */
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

    public enum RequestedDraftStatusEnum {
        ACTIVE,
        PUBLISHED,
        REJECTED
    }
}
