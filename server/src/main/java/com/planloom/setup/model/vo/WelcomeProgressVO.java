package com.planloom.setup.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

/**
 * 当前规划空间的首次引导进度。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record WelcomeProgressVO(Boolean aiSkipped, Instant completedAt) {
}
