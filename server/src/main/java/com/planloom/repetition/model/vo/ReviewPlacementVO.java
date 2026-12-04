package com.planloom.repetition.model.vo;

import java.time.LocalDate;
import java.util.List;

/**
 * 根据预计剩余时长和可用容量比较下一业务日的复习安排。
 *
 * @author silas
 * @since 2026-12-03
 */
public record ReviewPlacementVO(LocalDate businessDate, String reviewSequenceId, int round,
    int estimatedRemainingMinutes, int availableMinutes, int shortfallMinutes, List<ReviewPlacementChoiceVO> choices) {

    /**
     * 下一业务日期可直接用既有复习标识排入的分钟数，或暂缓。
     *
     * @author silas
     * @since 2026-12-03
     */
    public record ReviewPlacementChoiceVO(Kind kind, int plannedMinutes) {
    }

    /**
     * 预计和可用容量决定的安排选项。
     *
     * @author silas
     * @since 2026-12-03
     */
    public enum Kind {
        /** 下一业务日安排完整剩余范围。 */
        FULL,
        /** 下一业务日不安排。 */
        DEFER,
        /** 下一业务日先安排其中一段。 */
        SPLIT
    }
}
