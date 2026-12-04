package com.planloom.task.model.dto;

import com.planloom.task.model.enums.TaskNoteKind;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 保存任务或一个具名内部阶段的一种备注。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record UpdateTaskNoteDTO(@Size(min = 1, max = 200) @Pattern(regexp = "[^\\x00]*") String stageName,
    @NotNull TaskNoteKind kind, @NotNull @Size(max = 4000) @Pattern(regexp = "[^\\x00]*") String content) {
}
