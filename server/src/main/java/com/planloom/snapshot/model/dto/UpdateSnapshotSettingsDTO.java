package com.planloom.snapshot.model.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 修改 HTML 快照备注与反馈开关的请求。
 *
 * @author silas
 * @since 2026-11-21
 */
public record UpdateSnapshotSettingsDTO(@NotNull @Min(0) Long baseVersion, @NotNull Boolean includeNotes) {
}
