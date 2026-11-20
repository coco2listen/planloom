package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.CloudSyncProvider;
import com.planloom.setup.model.enums.CloudSyncState;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * 规划空间位置的云同步信息。
 *
 * @author silas
 * @since 2026-11-20
 */
public record CloudSyncVO(
    @Valid CloudSyncProvider provider,
    @NotNull @Valid CloudSyncState state) {
}
