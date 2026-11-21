package com.planloom.repetition.model.entity;

import lombok.Getter;
import lombok.Setter;

/**
 * 持久化复习轮次的达标事实及其归属的业务日期。
 *
 * @author silas
 * @since 2026-11-20
 */
@Getter
@Setter
public class ReviewPass {
    private Long id;
    private Long reviewSequenceId;
    private Integer roundNo;
    private Long planItemId;
    private Long unplannedActivityId;
    private String completionBusinessDate;
    private Long confirmedAt;
    private Long revokedAt;
    private Long operationId;
    private Long revokedOperationId;

}
