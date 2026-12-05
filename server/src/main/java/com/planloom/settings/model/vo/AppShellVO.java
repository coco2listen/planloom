package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import java.time.LocalDate;

public record AppShellVO(
    @Valid LocalDate currentBusinessDate,
    String runningTimerRevision) {
}
