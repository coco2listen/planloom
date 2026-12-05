package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record FreeSlotVO(
    @NotNull OffsetDateTime startAt,
    @NotNull OffsetDateTime endAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ActivityTagRefVO activityTag) {
}
