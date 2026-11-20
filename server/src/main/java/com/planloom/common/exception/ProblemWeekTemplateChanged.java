package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 周模板编辑基准发生变化后的当前版本和待生效版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
@JsonPropertyOrder({"currentVersionId", "pendingVersion", "pendingVersionId"})
public record ProblemWeekTemplateChanged(String currentVersionId, String pendingVersionId, Long pendingVersion) {
}
