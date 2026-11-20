package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayplan.model.enums.AiRevisionKind;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 最新一次 AI 修订的摘要及来源。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AiRevisionSummaryVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) String clientLabel,
    @NotNull @Valid AiRevisionKind kind,
    @NotNull @Valid OffsetDateTime revisionAt,
    @NotNull Boolean webEditedAfter) {
}
