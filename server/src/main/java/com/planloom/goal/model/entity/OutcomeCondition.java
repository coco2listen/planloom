package com.planloom.goal.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 阶段退出或里程碑达成所需的成果条件。
 *
 * @author silas
 * @since 2026-11-20
 */
public record OutcomeCondition(@TableId(type = IdType.INPUT) long id, Long milestoneId, Long phaseId, String content,
    Long referencedMilestoneId, int displayOrder, long version, long createdAt, long updatedAt) {
}
