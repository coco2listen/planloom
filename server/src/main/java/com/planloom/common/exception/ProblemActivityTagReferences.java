package com.planloom.common.exception;

import java.time.LocalDate;
import java.util.List;

/** 阻止停用活动标签的周模板及作息例外引用。 */
public record ProblemActivityTagReferences(
        int weekTemplateSlotCount, int pendingTemplateSlotCount, List<LocalDate> exceptionDates) {}
