package com.planloom.rule.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.rule.model.entity.Rule.DisabledReason;
import com.planloom.rule.model.entity.Rule.Status;
import java.time.Instant;
import java.util.List;

/**
 * 带适用范围、当前生效版本及允许动作的规则。
 *
 * @author silas
 * @since 2026-11-20
 */
public record RuleVO(String ruleId, long version, String body, Status status, DisplayStatus displayStatus,
    @JsonInclude(JsonInclude.Include.ALWAYS) DisabledReason disabledReason,
    @JsonInclude(JsonInclude.Include.ALWAYS) Instant disabledAt,
    RuleScopeVO scope, LastChange lastChange, boolean lastChangeViaProposal, List<PendingChangeVO> pendingChanges,
    List<Action> allowedActions, List<RuleBlockedActionVO> blockedActions) {
    /**
     * 以当前业务日期派生过期状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum DisplayStatus {
        /** 有效或尚未到适用日期。 */
        ACTIVE,
        /** 临时规则已过有效期。 */
        EXPIRED,
        /** 已停用。 */
        DISABLED
    }

    /**
     * 可维护规则的动作。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Action {
        /** 编辑正文。 */
        UPDATE_TEXT,
        /** 调整适用范围。 */
        CHANGE_SCOPE,
        /** 停用。 */
        DISABLE,
        /** 恢复启用。 */
        ENABLE
    }

    /** 当前状态下不可执行的操作。 */
    public record RuleBlockedActionVO(Action action, BlockReason reason) {
    }

    /**
     * 规则维护操作的阻断原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum BlockReason {
        /** 规则已停用。 */
        RULE_DISABLED
    }
}
