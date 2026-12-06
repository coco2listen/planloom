package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

public record TaskItemCollection(@TableId(type = IdType.INPUT) Long id, long taskId, long collectionId) {
}
