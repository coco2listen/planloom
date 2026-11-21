package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.OffsetDateTime;

/**
 * 已确认复盘的首次确认时刻和后续执行事实更新状态。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DayReviewConfirmationStateVO(OffsetDateTime firstConfirmedAt, boolean updatedAfterConfirmation,
    @JsonInclude(JsonInclude.Include.ALWAYS) OffsetDateTime lastUpdatedAt) {
}
