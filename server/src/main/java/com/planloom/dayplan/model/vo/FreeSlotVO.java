package com.planloom.dayplan.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 未被计划项占用的可用时段。
 *
 * @author silas
 * @since 2026-11-21
 */
public record FreeSlotVO(
    @NotNull OffsetDateTime startAt,
    @NotNull OffsetDateTime endAt,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ActivityTagRefVO activityTag) {
}
