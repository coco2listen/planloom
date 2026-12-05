package com.planloom.rule.model.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;
import org.openapitools.jackson.nullable.JsonNullable;

@Builder
@Jacksonized
public record CreateRuleDTO(
    @NotNull @Size(min = 1, max = 4000) String body,
    @NotNull List<@NotNull @Pattern(regexp = "[0-9]{1,19}") String> goalIds,
    JsonNullable<LocalDate> dateFrom, JsonNullable<LocalDate> dateTo) {
}
