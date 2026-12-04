package com.planloom.task.model.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;

/**
 * 按载体业务日期或字面文本查找候选任务的执行事实。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskExecutionFactSearchDTO(
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateFrom,
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dateTo,
    @Pattern(regexp = "[^\\x00]*") @Size(min = 1, max = 200) String q,
    @Size(min = 1, max = 512) String before,
    @Min(1) @Max(30) Integer limit) {
}
