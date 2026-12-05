package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.enums.DispositionKind;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record DispositionVO(
    @NotNull DispositionKind kind,
    @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate notBeforeDate) {
}
