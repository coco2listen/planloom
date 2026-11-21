package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;

/**
 * 目标详情中与目标有关的待确认变更入口。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChangeSummaryVO(String pendingChangeId, PreviewRefVO target, String changeType) {
}
