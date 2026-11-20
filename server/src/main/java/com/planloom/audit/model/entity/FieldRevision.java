package com.planloom.audit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 持久化单个业务字段在某次操作中的修订，包含变更时的实体版本与前后值。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class FieldRevision {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long operationId;
    private String entityType;
    private Long entityId;
    private Long entityVersion;
    private String fieldName;
    private String oldValue;
    private String newValue;
}
