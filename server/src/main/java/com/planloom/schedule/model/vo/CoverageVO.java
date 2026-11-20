package com.planloom.schedule.model.vo;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/**
 * 周模板的覆盖检查结果。
 *
 * @author silas
 * @since 2026-11-20
 */
public record CoverageVO(
    @NotNull Boolean complete,
    @NotNull List<@Valid CoverageIssueVO> issues) {
}
