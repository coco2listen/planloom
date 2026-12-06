package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

public record ItemCollection(@TableId(type = IdType.INPUT) Long id, String name, long createdAt) {
}
