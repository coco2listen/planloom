package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;

/** 周模板编辑基准发生变化后的当前版本和待生效版本。 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record ProblemWeekTemplateChanged(String currentVersionId, String pendingVersionId, Long pendingVersion) {}
