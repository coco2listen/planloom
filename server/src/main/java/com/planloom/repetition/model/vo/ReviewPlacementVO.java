package com.planloom.repetition.model.vo;

import java.time.LocalDate;
import java.util.List;

public record ReviewPlacementVO(LocalDate businessDate, String reviewSequenceId, int round,
    int estimatedRemainingMinutes, int availableMinutes, int shortfallMinutes, List<ReviewPlacementChoiceVO> choices) {

    public record ReviewPlacementChoiceVO(Kind kind, int plannedMinutes) {
    }

    public enum Kind {
        FULL,
        DEFER,
        SPLIT
    }
}
