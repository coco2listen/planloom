package com.planloom.execution.model.vo;

import com.planloom.audit.model.enums.LastChange;
import com.planloom.execution.model.enums.ExecutionDeletionTarget;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;

/**
 * 当前规划空间指定对象的永久删除证据，日期属于整个删除操作。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ExecutionDeletionVO(
    @NotNull ExecutionDeletionTarget targetType,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String targetId,
    @NotNull LocalDate operationAffectedBusinessDate,
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String operationId,
    @NotNull @Valid LastChange change) {
}
