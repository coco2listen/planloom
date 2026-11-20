package com.planloom.audit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存业务操作的类型、渠道、客户端标签与发生时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class OperationRecord {
    @TableId(type = IdType.INPUT)
    private Long id;
    private String channel;
    private String clientLabel;
    private String operationType;
    private Long occurredAt;
}
