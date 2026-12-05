package com.planloom.dayplan.service;

import java.time.Instant;
import java.time.LocalDate;

public interface PlanItemDateService {
    public StartBounds startBounds(LocalDate from);

    record StartBounds(Instant earliest, Instant latest) {
    }

    public void reassignBusinessDates(LocalDate from);
}
