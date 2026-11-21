package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 带可选未满足原因的依赖边。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskDependency(
    long taskId, long dependsOnTaskId, String unmetReason, Long unmetReasonAt, long createdAt) {
}
