package com.planloom.pendingchange.model.vo;

import com.planloom.pendingchange.model.enums.PendingChangeAction;
import com.planloom.pendingchange.model.enums.PendingChangeBlockReason;

/**
 * 待确认变更的暂时阻断动作。
 *
 * @author silas
 * @since 2026-11-20
 */
public record PendingChangeBlockedActionVO(PendingChangeAction action, PendingChangeBlockReason reason) {
}
