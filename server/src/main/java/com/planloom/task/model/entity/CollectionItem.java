package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

public record CollectionItem(@TableId(type = IdType.INPUT) Long id, long collectionId, String title, String content,
    long createdAt, long updatedAt) {
}
