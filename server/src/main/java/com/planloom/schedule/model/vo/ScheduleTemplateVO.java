package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record ScheduleTemplateVO(
    @NotNull List<@Valid ScheduleTemplateSlotVO> baseSlots) {
}
