package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record TimeZoneListVO(
    @NotNull List<@Valid TimeZoneVO> items,
    @NotNull @Min(0) Integer total) {
}
