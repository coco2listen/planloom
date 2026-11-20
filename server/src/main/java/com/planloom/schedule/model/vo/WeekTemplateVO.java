package com.planloom.schedule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;

/**
 * 含时段与覆盖状态的周模板。
 *
 * @author silas
 * @since 2026-11-20
 */
@JsonPropertyOrder({"coverage", "slots", "versionId"})
public record WeekTemplateVO(
    @JsonInclude(JsonInclude.Include.ALWAYS) @Pattern(regexp = "^[0-9]{1,19}$") String versionId,
    @NotNull List<@Valid WeekTemplateSlotVO> slots,
    @NotNull @Valid CoverageVO coverage) {
}
