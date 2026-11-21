package com.planloom.audit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 永久删除留下的无内容元数据。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DeletionRecord(@TableId(type = IdType.INPUT) long id, String entityType, long entityId,
    String fieldName, Long operationId, Long deletedAt, String ownerEntityType, Long ownerEntityId) {
}
