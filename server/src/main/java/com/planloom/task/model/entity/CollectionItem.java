package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 条目集合中可单独跟踪的内容。
 *
 * @author silas
 * @since 2026-12-03
 */
public record CollectionItem(@TableId(type = IdType.INPUT) long id, long collectionId, String title, String content,
    long version, long createdAt, long updatedAt) {
}
