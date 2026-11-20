package com.planloom.audit.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 保存幂等请求的指纹、原响应状态与回读目标。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class IdempotencyRecord {
    @TableId(type = IdType.INPUT)
    private String idempotencyKey;
    private String channel;
    private String requestFingerprint;
    private Integer httpStatus;
    private String resourceType;
    private Long resourceId;
    private Long operationId;
    private Long createdAt;
}
