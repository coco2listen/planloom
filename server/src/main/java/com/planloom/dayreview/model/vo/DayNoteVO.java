package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayreview.model.enums.DayNoteKind;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * 附有业务日期和用途的备注。
 *
 * @author silas
 * @since 2026-12-03
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record DayNoteVO(LocalDate businessDate, DayNoteKind kind, String content, OffsetDateTime updatedAt) {
}
