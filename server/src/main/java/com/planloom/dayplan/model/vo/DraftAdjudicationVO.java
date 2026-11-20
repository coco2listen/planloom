package com.planloom.dayplan.model.vo;

import com.planloom.dayplan.model.enums.AdjudicationOutcome;
import com.planloom.dayplan.model.enums.DraftItemField;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * AI 对 Web 编辑过的单个计划项字段作出的取舍。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DraftAdjudicationVO(
    @NotNull @Valid DraftItemField field,
    @NotNull @Valid AdjudicationOutcome outcome) {
}
