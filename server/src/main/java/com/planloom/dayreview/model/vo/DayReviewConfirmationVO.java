package com.planloom.dayreview.model.vo;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 一次性复盘确认留下的业务日期和首次确认时刻。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DayReviewConfirmationVO(LocalDate businessDate, OffsetDateTime confirmedAt) {
}
