package com.planloom.schedule.model.vo;

import com.planloom.audit.model.enums.LastChange;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 一个已提交的完整作息模板版本及其保存来源。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ScheduleTemplateHistoryItemVO(
    @NotNull @Valid ScheduleTemplateVO template,
    @NotNull @Pattern(regexp = "^[1-9][0-9]{0,18}$") String operationId,
    @NotNull @Valid LastChange change) {
}
