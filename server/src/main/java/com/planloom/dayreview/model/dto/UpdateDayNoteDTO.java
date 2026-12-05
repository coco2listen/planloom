package com.planloom.dayreview.model.dto;

import com.planloom.dayreview.model.enums.DayNoteKind;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateDayNoteDTO(@NotNull DayNoteKind kind,
    @NotNull @Size(max = 4000) @Pattern(regexp = "[^\\x00]*") String content) {
}
