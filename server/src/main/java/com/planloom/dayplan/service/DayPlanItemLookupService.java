package com.planloom.dayplan.service;

import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public interface DayPlanItemLookupService {
    public record CurrentItem(long id, LocalDate date, String title) {}

    public boolean exists(long id);

    public Map<Long, String> titles(Set<Long> ids);

    public Optional<CurrentItem> currentItem(long id);
}
