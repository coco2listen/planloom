package com.planloom.setup.model.dto;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.setup.model.enums.WelcomeStep;
import jakarta.validation.constraints.NotNull;

/**
 * 标记首次引导的当前步骤，并记录是否跳过 AI 集成。
 *
 * @author silas
 * @since 2026-11-21
 */
public record CompleteWelcomeStepDTO(@NotNull WelcomeStep step, @JsonSetter(nulls = Nulls.SET) Boolean aiSkipped) {
}
