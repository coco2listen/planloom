package com.planloom.execution.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.execution.model.enums.DispositionKind;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/**
 * 执行事实关联的处置意愿及延期日期。
 *
 * @author silas
 * @since 2026-11-21
 */
public record DispositionVO(
    @NotNull DispositionKind kind,
    @JsonInclude(JsonInclude.Include.ALWAYS) LocalDate notBeforeDate) {
}
