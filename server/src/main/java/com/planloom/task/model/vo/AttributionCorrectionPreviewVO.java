package com.planloom.task.model.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.PreviewRefVO;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

/**
 * 历史归属更正的范围及按目标、月份计算的实际投入变化。
 *
 * @author silas
 * @since 2026-11-20
 */
public record AttributionCorrectionPreviewVO(LocalDate dateFrom, LocalDate dateTo,
    PreviewRefVO fromGoal, @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) PreviewRefVO toGoal,
    int segmentCount, int dayCount,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) Long totalSeconds,
    List<AttributionDeltaVO> deltas, boolean globalTotalUnchanged, boolean futureBackfillApplies,
    @JsonInclude(JsonInclude.Include.NON_NULL) @JsonSetter(nulls = Nulls.SET) List<String> affectedSegmentIds) {
    /**
     * 一个目标在一个月的投入变化或去重提示。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record AttributionDeltaVO(PreviewRefVO goal, YearMonth month, long deltaSeconds, boolean alreadyCounted) {
    }

}
