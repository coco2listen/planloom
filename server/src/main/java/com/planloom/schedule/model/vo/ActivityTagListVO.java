package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record ActivityTagListVO(
    @NotNull List<@Valid ActivityTagVO> items,
    @NotNull @Min(0) Integer total) {
}
