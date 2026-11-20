package com.planloom.setup.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.SchemaCompatibility;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

/**
 * 已存在规划空间的文件及结构兼容性。
 *
 * @author silas
 * @since 2026-11-20
 */
public record ExistingPlanningSpaceVO(
    @NotNull String appSchemaVersion,
    @NotNull @Valid LocalPath database,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Valid OffsetDateTime lastUsedAt,
    @NotNull String name,
    @NotNull @Valid SchemaCompatibility schemaCompatibility,
    @JsonInclude(JsonInclude.Include.ALWAYS) String schemaVersion,
    @NotNull @Valid OffsetDateTime setupCompletedAt) {
}
