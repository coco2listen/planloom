package com.planloom.repetition.model.entity;

import java.time.LocalDate;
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
    private String actualCompletionBusinessDate;
    private Long confirmedAt;
    private Long revokedAt;
    private Long operationId;
    private Long revokedOperationId;

    /**
     * 获取轮次使用的实际完成业务日。旧达标沿用原承载业务日。
     *
     * @return 快照中的完成业务日
     */
    public LocalDate effectiveCompletionDate() {
        return LocalDate
            .parse(actualCompletionBusinessDate == null ? completionBusinessDate : actualCompletionBusinessDate);
    }
}
