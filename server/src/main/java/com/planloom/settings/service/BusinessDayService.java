package com.planloom.settings.service;

import com.planloom.settings.model.vo.BusinessDayVO;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;

public interface BusinessDayService {
    public record Day(LocalDate date, Instant start, Instant end, ZoneId zone, String boundary,
        long settingId, boolean published) {
    }

    public LocalDate today();

    public LocalDate currentDate(Instant now);

    public Day day(LocalDate date);

    public Map<LocalDate, Day> days(Set<LocalDate> dates);

    public List<Day> days(LocalDate from, LocalDate to);

    public Day fix(LocalDate date);

    public void markPublished(LocalDate date, Instant now);

    public BusinessDayVO businessDay(LocalDate date);

    public BusinessDayVO businessDay(LocalDate date, Instant now);

    public BusinessDayVO businessDay(LocalDate date, Instant now, boolean scheduleConfigured);

    public BusinessDayVO freeze(LocalDate date);

    public Instant resolve(String local, Integer offsetMinutes, ZoneId zone);
}
