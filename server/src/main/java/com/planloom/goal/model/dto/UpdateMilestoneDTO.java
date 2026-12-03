package com.planloom.goal.model.dto;

import jakarta.validation.Valid;
import com.planloom.common.model.dto.BaseVersionDeserializer;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.openapitools.jackson.nullable.JsonNullable;

import lombok.Builder;
import tools.jackson.databind.annotation.JsonDeserialize;
import lombok.extern.jackson.Jacksonized;

/**
 * MCP 修改里程碑属性，延期须按重大操作单独提交。
 *
 * @author silas
 * @since 2026-11-20
 */
@Builder
@Jacksonized
public record UpdateMilestoneDTO(
    @JsonDeserialize(using = BaseVersionDeserializer.class) @Min(0) Long baseVersion,
    @Size(min = 1, max = 200) String name,
    JsonNullable<@Size(max = 4000) String> description,
    JsonNullable<LocalDate> expectedDate,
    List<@NotNull @Valid ConditionDTO> conditions,
    @Size(min = 1, max = 2000) String aiNote,
    @Pattern(regexp = "[0-9]{1,19}") String supersedesPendingChangeId) {
}
