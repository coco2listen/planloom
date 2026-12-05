package com.planloom.dayreview.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.dayreview.model.enums.DayNoteKind;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record DayNoteVO(LocalDate businessDate, DayNoteKind kind, String content, OffsetDateTime updatedAt) {
}
