package com.planloom.dayplan.service;

import java.time.LocalDate;
import java.util.Optional;

public interface DayPlanItemLookupService {
    public record CurrentItem(long id, LocalDate date, String title) {}

    public boolean exists(long id);

    public Optional<String> title(long id);

    public Optional<CurrentItem> currentItem(long id);
}
