package com.planloom.common.exception;

import com.planloom.settings.model.enums.LaunchMode;
import com.planloom.setup.model.enums.LocalPath;

/**
 * 启动方式切换失败的原因和从 macOS 重读的结果。
 *
 * @author silas
 * @since 2026-11-21
 */
public record LaunchModeFailure(String reason, LocalPath path, LaunchMode actualMode) {
}
