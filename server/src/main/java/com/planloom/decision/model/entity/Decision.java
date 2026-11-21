package com.planloom.decision.model.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.decision.model.enums.DecisionStatus;

/**
 * 决策在当前版本的问题、结论与状态。
 *
 * @author silas
 * @since 2026-11-20
 */
public record Decision(@TableId long id, String question, String conclusion, DecisionStatus status,
    long version, long createdAt, long updatedAt) {
}
