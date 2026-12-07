package com.planloom.rule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

public interface RuleRequestDTO {
    @Builder
    @Jacksonized
    public record ChangeRuleScopeDTO(
        @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
        JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo) {
    }

    @Builder
    @Jacksonized
    public record CreateRuleDTO(
        @NotNull @Size(min = 1, max = 4000) String body,
        @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
        JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo) {
    }

    @Builder
    @Jacksonized
    public record EnableRuleDTO(
        @Size(min = 1) List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds) {
    }

    @Builder
    @Jacksonized
    public record UpdateRuleTextDTO(
        @NotNull @Size(min = 1, max = 4000) String body) {
    }
}
