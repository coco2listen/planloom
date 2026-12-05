package com.planloom.task.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

public record TaskExecutionFactSearchDTO(
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
    @Pattern(regexp = "[^\\x00]*") @Size(min = 1, max = 200) String q,
    @Size(min = 1, max = 512) String before,
    @Min(1) @Max(30) Integer limit) {
}
