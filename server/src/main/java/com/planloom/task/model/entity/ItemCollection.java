package com.planloom.task.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;

/**
 * 多项任务共用的条目集合。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ItemCollection(@TableId(type = IdType.INPUT) long id, String name, long createdAt) {
}
