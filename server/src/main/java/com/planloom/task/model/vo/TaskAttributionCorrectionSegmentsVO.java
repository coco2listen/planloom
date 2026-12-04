package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.planloom.common.exception.PreviewRefVO;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * 任务历史归属更正范围内各执行时段的当前统计归属。
 *
 * @author silas
 * @since 2026-12-03
 */
public record TaskAttributionCorrectionSegmentsVO(List<SegmentVO> items, int total) {
    /**
     * 同一读取事务内的执行时段与其物化目标。
     *
     * @author silas
     * @since 2026-12-03
     */
    public record SegmentVO(String segmentId, LocalDate businessDate, Instant startedAt,
        @JsonInclude(JsonInclude.Include.ALWAYS) Instant endedAt, boolean voided, List<PreviewRefVO> goals) {
    }
}
