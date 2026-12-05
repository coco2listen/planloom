package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import java.time.LocalDate;
import java.util.List;

@JsonPropertyOrder({"exceptionDates", "templateSlotCount"})
public record ProblemActivityTagReferences(int templateSlotCount, List<LocalDate> exceptionDates) {
}
