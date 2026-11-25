package com.planloom.task.model.vo;

import com.planloom.common.exception.RefTargetType;
import com.planloom.task.model.enums.TaskStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 任务列表中尚未完成的直接前置任务。
 *
 * @author silas
 * @since 2026-11-25
 */
public record TaskUnmetPredecessorVO(@NotNull RefTargetType type, @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String id,
    @NotNull String name, boolean deleted, @NotNull TaskStatus status) {
}
