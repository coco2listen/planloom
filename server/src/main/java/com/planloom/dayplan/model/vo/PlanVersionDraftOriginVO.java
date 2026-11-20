package com.planloom.dayplan.model.vo;

import jakarta.validation.constraints.NotNull;

/**
 * 首个正式计划版本对应草稿的 AI 生成与 Web 编辑信息。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PlanVersionDraftOriginVO(
    @NotNull Boolean aiGenerated,
    @NotNull Boolean webEditedBeforePublish) {
}
