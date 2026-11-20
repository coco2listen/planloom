package com.planloom.settings.service;

import com.planloom.generated.model.BusinessDayVO;
import com.planloom.generated.model.LocalDateTimeDTO;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

public interface BusinessDayService {
    record Day(LocalDate date, Instant start, Instant end, ZoneId zone, String boundary,
               long settingId, boolean published) {}

    LocalDate today();
    LocalDate currentDate(Instant now);
    Day day(LocalDate date);
    List<Day> days(LocalDate from, LocalDate to);
    Day fix(LocalDate date);
    void markPublished(LocalDate date, Instant now);
    BusinessDayVO businessDay(LocalDate date);
    BusinessDayVO freeze(LocalDate date);
    Instant resolve(LocalDateTimeDTO local, ZoneId zone);
}
