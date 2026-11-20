package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 可用活动标签的列表与总数。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ActivityTagListVO(
    @NotNull List<@Valid ActivityTagVO> items,
    @NotNull @Min(0) Integer total) {
}
