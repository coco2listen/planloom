package com.planloom.settings.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 可供选择的业务时区列表。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TimeZoneListVO(
    @NotNull List<@Valid TimeZoneVO> items,
    @NotNull @Min(0) Integer total) {
}
