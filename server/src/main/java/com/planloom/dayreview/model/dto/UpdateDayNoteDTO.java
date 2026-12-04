package com.planloom.dayreview.model.dto;

import com.planloom.dayreview.model.enums.DayNoteKind;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 保存一个业务日期的一种备注。
 *
 * @author silas
 * @since 2026-12-03
 */
public record UpdateDayNoteDTO(@NotNull DayNoteKind kind,
    @NotNull @Size(max = 4000) @Pattern(regexp = "[^\\x00]*") String content) {
}
