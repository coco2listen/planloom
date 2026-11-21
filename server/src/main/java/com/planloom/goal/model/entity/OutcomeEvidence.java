package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.TableName;

/**
 * 成果证明的持久化记录。撤回保留原有内容和引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@TableName("outcome_evidence")
public record OutcomeEvidence(long id, long outcomeConditionId, String content, String linkUrl, String localPath,
    Long taskId, Long withdrawnAt, long version, long createdAt, long updatedAt) {
}
