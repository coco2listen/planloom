package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.planloom.schedule.model.enums.ActivityTagAction;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 活动标签详情及其可执行操作。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({
    "activityTagId",
    "allowedActions",
    "builtinCode",
    "category",
    "colorKey",
    "disabledAt",
    "includeInPlan",
    "name",
    "version"
})
public record ActivityTagVO(
    @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String activityTagId,
    @NotNull @Min(0L) Long version,
    @NotNull String name,
    @NotNull @Valid ActivityTagCategory category,
    @JsonInclude(JsonInclude.Include.ALWAYS) String builtinCode,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid ColorKey colorKey,
    @NotNull Boolean includeInPlan,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime disabledAt,
    @NotNull List<ActivityTagAction> allowedActions) {
}
