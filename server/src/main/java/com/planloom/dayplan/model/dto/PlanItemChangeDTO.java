package com.planloom.dayplan.model.dto;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import com.planloom.common.model.dto.TimeRangeDTO;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Builder;
import lombok.extern.jackson.Jacksonized;

/**
 * 对已有正式计划中的一个计划项执行的变更。
 *
 * @author silas
 * @since 2026-12-03
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "kind")
@JsonSubTypes({
    @JsonSubTypes.Type(value = PlanItemChangeDTO.AddPlanItemChangeDTO.class, name = "ADD"),
    @JsonSubTypes.Type(value = PlanItemChangeDTO.MovePlanItemChangeDTO.class, name = "MOVE"),
    @JsonSubTypes.Type(value = PlanItemChangeDTO.RemovePlanItemChangeDTO.class, name = "REMOVE")
})
public sealed interface PlanItemChangeDTO {
    /**
     * 把已有任务、复习轮次或生活活动排入正式计划。
     *
     * @author silas
     * @since 2026-12-03
     * @param item 待排入的计划项
     */
    public record AddPlanItemChangeDTO(@NotNull @Valid CreateDayPlanItemDTO item) implements PlanItemChangeDTO {
    }

    /**
     * 按稳定标识修改时段。
     *
     * @author silas
     * @since 2026-12-03
     * @param planItemId 计划项标识
     * @param timeRange 新时段
     * @param confirmedDelayedRest 用户确认在新时段后一次性延后休息
     */
    @Builder
    @Jacksonized
    public record MovePlanItemChangeDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @NotNull @Valid TimeRangeDTO timeRange,
        @Valid DelayedRestDTO confirmedDelayedRest) implements PlanItemChangeDTO {
    }

    /**
     * 从正式计划移出指定项。
     *
     * @author silas
     * @since 2026-12-03
     * @param planItemId 计划项标识
     * @param basePlanVersion 用户确认时的计划编辑版本
     */
    public record RemovePlanItemChangeDTO(
        @NotNull @Pattern(regexp = "^[0-9]{1,19}$") String planItemId,
        @NotNull @Min(0L) Long basePlanVersion) implements PlanItemChangeDTO {
    }
}
