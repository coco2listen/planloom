package com.planloom.dayplan.service;

import java.time.Instant;
import java.time.LocalDate;

public interface PlanItemDateService {
    public Instant latestStart(LocalDate from);

    public void reassignBusinessDates(LocalDate from);
}
