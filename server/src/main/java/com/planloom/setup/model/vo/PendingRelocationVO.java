package com.planloom.setup.model.vo;

import com.planloom.setup.model.enums.RelocationMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * 在下次启动时执行的规划空间更换请求。
 *
 * @author silas
 * @since 2026-11-21
 */
public record PendingRelocationVO(
    @NotNull UUID id,
    @NotNull RelocationMode mode,
    @NotBlank String directory,
    @NotNull Boolean deleteOldDirectory) {
}
