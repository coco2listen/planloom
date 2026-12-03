package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * 整天重排的原始提交回执。
 *
 * @author silas
 * @since 2026-12-03
 */
public record DayPlanReplanReceiptVO(
    String planId,
    List<String> affectedPlanItemIds,
    @JsonInclude(JsonInclude.Include.ALWAYS) Integer versionNo) {
}
