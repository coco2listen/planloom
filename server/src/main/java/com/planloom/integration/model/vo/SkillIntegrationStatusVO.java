package com.planloom.integration.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.integration.model.enums.IntegrationCheckFailureReason;
import com.planloom.integration.model.enums.IntegrationState;
import com.planloom.setup.model.enums.LocalPath;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.util.List;

/**
 * Skill 目录、真实安装数量及冲突或检查失败信息。
 *
 * @author silas
 * @since 2026-11-21
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SkillIntegrationStatusVO(
    @NotNull IntegrationState state,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) @PositiveOrZero Integer installedCount,
    @Positive int expectedCount, @JsonSetter(nulls = Nulls.SET) LocalPath directory,
    @NotNull List<IntegrationConflictVO> conflicts,
    @JsonSetter(nulls = Nulls.SET) IntegrationCheckFailureReason checkFailure) {
}
