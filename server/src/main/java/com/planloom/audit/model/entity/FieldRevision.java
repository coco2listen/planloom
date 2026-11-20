package com.planloom.audit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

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
