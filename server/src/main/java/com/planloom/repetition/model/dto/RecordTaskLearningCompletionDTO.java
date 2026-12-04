package com.planloom.repetition.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 用户明确给出的完整主题或整项学习完成事实。
 *
 * @author silas
 * @since 2026-12-03
 */
@Builder
@Jacksonized
public record RecordTaskLearningCompletionDTO(@NotNull LocalDate businessDate,
    @Size(max = 200) @Pattern(regexp = "(?Us).*\\S.*") String topic, @NotBlank @Size(max = 4000) String content) {
}
