package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@JsonPropertyOrder({"activityTagId", "builtinCode", "category", "colorKey", "name"})
public record ActivityTagRefVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull String name,
    @NotNull @Valid ActivityTagCategory category,
    @JsonInclude(JsonInclude.Include.ALWAYS) String builtinCode,
    @JsonInclude(JsonInclude.Include.ALWAYS) String colorKey) {
}
