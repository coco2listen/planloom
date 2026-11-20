package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import java.time.LocalDate;
import java.util.List;

/**
 * 阻止停用活动标签的周模板及作息例外引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"exceptionDates", "pendingTemplateSlotCount", "weekTemplateSlotCount"})
public record ProblemActivityTagReferences(
        int weekTemplateSlotCount, int pendingTemplateSlotCount, List<LocalDate> exceptionDates) {}
