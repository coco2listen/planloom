package com.planloom.dayplan.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

/**
 * Plan Tomorrow 创建或整份替换草稿的请求，含完整的排程输入与 AI 摘要。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record ReplaceDraftDTO(
    JsonNullable<@Size(max = 4000) String> aiSummary,
    JsonNullable<@Min(0L) Long> baseDraftVersion,
    JsonNullable<@Pattern(regexp = "^[0-9]{1,19}$") String> draftId,
    @NotNull List<@Valid ReplaceDraftItemDTO> items,
    @NotNull List<@Valid UnscheduledTaskDTO> unscheduledTasks) {
    public ReplaceDraftDTO {
        aiSummary = aiSummary == null ? JsonNullable.undefined() : aiSummary;
        baseDraftVersion = baseDraftVersion == null ? JsonNullable.undefined() : baseDraftVersion;
        draftId = draftId == null ? JsonNullable.undefined() : draftId;
    }
}
