package com.planloom.schedule.model.vo;

import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 作息模板配置历史中的一次保存。
 *
 * @author silas
 * @since 2026-11-21
 */
public record ScheduleTemplateVersionVO(
    @NotNull String versionId,
    @NotNull OffsetDateTime effectiveAt,
    @NotNull OffsetDateTime savedAt,
    @NotNull Boolean superseded) {
}
