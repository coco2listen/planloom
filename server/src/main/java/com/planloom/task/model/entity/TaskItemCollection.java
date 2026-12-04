package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 任务与条目集合的关联。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskItemCollection(@TableId(type = IdType.INPUT) long id, long taskId, long collectionId) {
}
