package com.planloom.repetition.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

@Builder
@Jacksonized
public record UpdateReviewIntervalsDTO(
    @NotEmpty List<@NotNull @Valid ReviewIntervalDTO> intervals) {
}
