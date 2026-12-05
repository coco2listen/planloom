package com.planloom.settings.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.model.enums.BusinessDaySettingsAction;
import com.planloom.settings.model.enums.BusinessDaySettingsOutcome;
import com.planloom.settings.model.vo.BusinessDayConfigVO;
import com.planloom.settings.model.vo.BusinessDayIntervalVO;
import com.planloom.settings.model.vo.BusinessDaySettingsOutcomeVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDaySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.INVALID_INTERVAL;
import static com.planloom.common.exception.ProblemCode.NO_CHANGE;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_EXCEPTION_INVALID;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

/**
 * 在写事务中校验并保存业务日期设置，保持已固化业务日和作息例外有效。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class BusinessDaySettingsServiceImpl implements BusinessDaySettingsService {
    /** 新的业务日界只接受整点。 */
    private static final String WHOLE_HOUR = "([01][0-9]|2[0-3]):00";

    private final Clock clock;
    private final BusinessDayServiceImpl businessDays;
    private final DayBoundarySettingMapper settings;
    private final ScheduleService schedule;

    @Override
    public BusinessDaySettingsVO read() {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        DayBoundarySetting lastSaved = configs.getLast();
        return new BusinessDaySettingsVO(List.of(BusinessDaySettingsAction.CHANGE), List.of(),
            view(current, now), interval(businessDays.day(today)), view(lastSaved, now),
            interval(businessDays.day(today.plusDays(1))));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public BusinessDaySettingsOutcomeVO update(UpdateBusinessDaySettingsDTO request) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        DayBoundarySetting lastSaved = configs.getLast();
        boolean pending = current != lastSaved;
        boolean matchesCurrent = matches(request, current);
        boolean cancelling = pending && matchesCurrent;
        boolean validBoundary = cancelling || request.boundaryTime().matches(WHOLE_HOUR);
        if (!validBoundary || !ZoneId.getAvailableZoneIds().contains(request.zoneId())) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "请选择有效的业务时区与整点日界");
        }
        if (!pending && matchesCurrent) {
            throw new BusinessException(CONFLICT, NO_CHANGE, "业务日期设置没有变化");
        }
        LocalDate pendingDate = pending ? LocalDate.parse(lastSaved.getEffectiveFromDate()) : null;
        if (pending && matches(request, lastSaved)) {
            return new BusinessDaySettingsOutcomeVO(BusinessDaySettingsOutcome.SCHEDULED, pendingDate);
        }

        LocalDate lastFixed = businessDays.lastFixedDate();
        if (pending && lastFixed != null && !lastFixed.isBefore(pendingDate)) {
            throw new BusinessException(CONFLICT, INVALID_INTERVAL, "待生效的配置已被固化业务日引用");
        }

        boolean initial = lastFixed == null && !cancelling;
        LocalDate effective = effectiveDate(request, now, today, lastFixed, pendingDate, cancelling);
        List<DayBoundarySetting> proposed = new ArrayList<>();
        if (!initial) {
            proposed.addAll(pending ? configs.subList(0, configs.size() - 1) : configs);
        }
        if (!cancelling) {
            DayBoundarySetting candidate = setting(effective, request.zoneId(), request.boundaryTime());
            candidate.setId(0L);
            proposed.add(candidate);
        }
        validateIntervals(now, initial, effective, pendingDate, proposed);

        if (pending) {
            settings.deleteById(lastSaved.getId());
        }
        if (initial) {
            current.setEffectiveFromDate(effective.toString());
            current.setZoneId(request.zoneId());
            current.setBoundaryTime(request.boundaryTime());
            current.setCreatedAt(now.toEpochMilli());
            settings.updateById(current);
        } else if (!cancelling) {
            insertSetting(effective, request.zoneId(), request.boundaryTime(), now);
        }
        schedule.reanchorPendingSchedule(now);
        BusinessDaySettingsOutcome outcome = cancelling ? BusinessDaySettingsOutcome.CANCELLED
            : initial ? BusinessDaySettingsOutcome.IMMEDIATE : BusinessDaySettingsOutcome.SCHEDULED;
        return new BusinessDaySettingsOutcomeVO(outcome, effective);
    }

    private void validateIntervals(Instant now, boolean initial, LocalDate effective, LocalDate pendingDate,
        List<DayBoundarySetting> proposed) {
        Day transition = checkedDay(effective, proposed);
        if (!initial && !transition.start().isAfter(now)) {
            throw new BusinessException(CONFLICT, INVALID_INTERVAL, "新配置的生效业务日已经开始");
        }
        checkedDay(effective.plusDays(1), proposed);
        LocalDate from = pendingDate != null && pendingDate.isBefore(effective) ? pendingDate : effective;
        List<LocalDate> invalid = schedule.invalidExceptionDates(initial ? null : from, now,
            date -> checkedDay(date, proposed));
        if (!invalid.isEmpty()) {
            throw new BusinessException(CONFLICT, SCHEDULE_EXCEPTION_INVALID, "新配置会使作息例外失效",
                problem -> problem.setAffectedDates(invalid));
        }
    }

    private static Day checkedDay(LocalDate date, List<DayBoundarySetting> proposed) {
        try {
            return BusinessDayServiceImpl.calculated(date, proposed);
        } catch (BusinessException invalid) {
            throw new BusinessException(CONFLICT, INVALID_INTERVAL, "业务日区间不合法");
        }
    }

    private static boolean matches(UpdateBusinessDaySettingsDTO request, DayBoundarySetting row) {
        return request.zoneId().equals(row.getZoneId()) && request.boundaryTime().equals(row.getBoundaryTime());
    }

    private static LocalDate effectiveDate(UpdateBusinessDaySettingsDTO request, Instant now, LocalDate today,
        LocalDate lastFixed, LocalDate pendingDate, boolean cancelling) {
        if (cancelling) {
            return pendingDate;
        }
        if (lastFixed == null) {
            return proposedToday(now, request.zoneId(), request.boundaryTime());
        }
        return (lastFixed.isAfter(today) ? lastFixed : today).plusDays(1);
    }

    private static LocalDate proposedToday(Instant now, String zoneId, String boundary) {
        ZoneId zone = ZoneId.of(zoneId);
        LocalDate date = now.atZone(zone).toLocalDate();
        Instant start = date.atTime(LocalTime.parse(boundary)).atZone(zone).toInstant();
        return now.isBefore(start) ? date.minusDays(1) : date;
    }

    private void insertSetting(LocalDate date, String zoneId, String boundaryTime, Instant now) {
        DayBoundarySetting row = setting(date, zoneId, boundaryTime);
        row.setCreatedAt(now.toEpochMilli());
        settings.insert(row);
    }

    private static DayBoundarySetting setting(LocalDate date, String zoneId, String boundaryTime) {
        DayBoundarySetting row = new DayBoundarySetting();
        row.setEffectiveFromDate(date.toString());
        row.setBoundaryTime(boundaryTime);
        row.setZoneId(zoneId);
        return row;
    }

    private static BusinessDayIntervalVO interval(Day day) {
        return new BusinessDayIntervalVO(day.date(),
            Math.toIntExact(Duration.between(day.start(), day.end()).toMinutes()),
            day.end().atZone(day.zone()).toOffsetDateTime(), day.start().atZone(day.zone()).toOffsetDateTime());
    }

    private static BusinessDayConfigVO view(DayBoundarySetting row, Instant now) {
        return new BusinessDayConfigVO(row.getBoundaryTime(), LocalDate.parse(row.getEffectiveFromDate()),
            display(row.getZoneId(), now), row.getZoneId());
    }

    private static String display(String id, Instant now) {
        ZoneId zone = ZoneId.of(id);
        String offset = zone.getRules().getOffset(now).getId();
        return "UTC" + (offset.equals("Z") ? "+00:00" : offset) + " · "
            + zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE);
    }
}
