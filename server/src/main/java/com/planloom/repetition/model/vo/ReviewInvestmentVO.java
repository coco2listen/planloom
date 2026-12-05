package com.planloom.repetition.model.vo;

import com.planloom.execution.model.enums.SegmentOwnerType;
import java.time.Instant;
import java.time.LocalDate;

public record ReviewInvestmentVO(LocalDate businessDate, String segmentId, SegmentOwnerType ownerType, String ownerId,
    Instant startedAt, Instant endedAt) {
}
