package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import com.planloom.pendingchange.model.enums.PendingChangeType;

/**
 * 取消操作将使其失效的待确认变更。
 *
 * @author silas
 * @since 2026-11-24
 */
public record PendingChangeInvalidationVO(String pendingChangeId, PendingChangeType changeType, PreviewRefVO target) {
}
