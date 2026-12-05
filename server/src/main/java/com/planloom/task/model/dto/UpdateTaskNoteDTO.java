package com.planloom.task.model.dto;

import com.planloom.task.model.enums.TaskNoteKind;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateTaskNoteDTO(@Size(min = 1, max = 200) @Pattern(regexp = "[^\\x00]*") String stageName,
    @NotNull TaskNoteKind kind, @NotNull @Size(max = 4000) @Pattern(regexp = "[^\\x00]*") String content) {
}
