package com.planloom.settings.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.dayplan.service.PlanItemDateService;
import com.planloom.dayplan.service.PlanItemDateService.StartBounds;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.entity.BusinessDay;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.model.vo.BusinessDayConfigVO;
import com.planloom.settings.model.vo.BusinessDayIntervalVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.BusinessDaySettingsService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.INVALID_INTERVAL;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_EXCEPTION_INVALID;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class BusinessDaySettingsServiceImpl implements BusinessDaySettingsService {
    private static final String WHOLE_HOUR = "([01][0-9]|2[0-3]):00";

    private final Clock clock;
    private final BusinessDayServiceImpl businessDays;
    private final DayBoundarySettingMapper settings;
    private final BusinessDayMapper days;
    private final PlanItemDateService planItems;
    private final ScheduleService schedule;

    @Override
    public BusinessDaySettingsVO read() {
        Instant now = clock.instant();
        return view(now, businessDays.currentDate(now), businessDays.configurations().getLast());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public BusinessDaySettingsVO update(UpdateBusinessDaySettingsDTO request) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        LocalDate effective = today.plusDays(1);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting last = configs.getLast();
        if (!ZoneId.getAvailableZoneIds().contains(request.zoneId())) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "请选择有效的业务时区");
        }
        boolean sameAsSaved = request.zoneId().equals(last.getZoneId())
            && request.boundaryTime().equals(last.getBoundaryTime());
        if (sameAsSaved && !effective.isBefore(LocalDate.parse(last.getEffectiveFromDate()))) {
            return view(now, today, last);
        }
        if (!request.boundaryTime().matches(WHOLE_HOUR) && !sameAsSaved) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "请选择整点日界");
        }

        List<DayBoundarySetting> proposed = new ArrayList<>(configs.stream()
            .filter(config -> config.getEffectiveFromDate().compareTo(effective.toString()) < 0).toList());
        if (proposed.isEmpty()) {
            DayBoundarySetting initial = configs.getFirst();
            initial.setEffectiveFromDate(today.toString());
            settings.updateById(initial);
            proposed.add(initial);
        }

        DayBoundarySetting candidate = configs.stream()
            .filter(config -> config.getEffectiveFromDate().equals(effective.toString()))
            .findFirst().orElseGet(DayBoundarySetting::new);
        candidate.setEffectiveFromDate(effective.toString());
        candidate.setBoundaryTime(request.boundaryTime());
        candidate.setZoneId(request.zoneId());
        candidate.setCreatedAt(now.toEpochMilli());
        if (candidate.getId() == null) {
            settings.insert(candidate);
        } else {
            settings.updateById(candidate);
        }
        proposed.add(candidate);

        Day transition = checkedDay(effective, proposed);
        if (!transition.start().equals(businessDays.day(today).end())) {
            throw new BusinessException(CONFLICT, INVALID_INTERVAL, "新旧业务日区间无法连续衔接");
        }
        checkedDay(effective.plusDays(1), proposed);
        List<LocalDate> affected = schedule.invalidExceptionDates(effective, date -> checkedDay(date, proposed));
        if (!affected.isEmpty()) {
            throw new BusinessException(CONFLICT, SCHEDULE_EXCEPTION_INVALID, "业务日设置会使作息例外无效",
                problem -> problem.setAffectedDates(affected));
        }
        refreshFutureDays(effective, proposed);
        settings.delete(Wrappers.<DayBoundarySetting>query().gt("effective_from_date", effective.toString()));
        reassignFuturePlans(effective, proposed);
        return view(now, today, candidate);
    }

    private void refreshFutureDays(LocalDate effective, List<DayBoundarySetting> proposed) {
        List<BusinessDay> existing = days.selectList(Wrappers.<BusinessDay>query()
            .ge("business_date", effective.toString()).orderByAsc("business_date"));
        List<BusinessDay> later = new ArrayList<>();
        for (BusinessDay row : existing) {
            Day replacement = checkedDay(LocalDate.parse(row.getBusinessDate()), proposed);
            if (replacement.start().toEpochMilli() > row.getStartAt()
                || replacement.end().toEpochMilli() > row.getEndAt()) {
                later.add(row);
            } else {
                refresh(row, replacement);
            }
        }
        for (BusinessDay row : later.reversed()) {
            refresh(row, checkedDay(LocalDate.parse(row.getBusinessDate()), proposed));
        }
    }

    private void refresh(BusinessDay row, Day replacement) {
        days.update(Wrappers.<BusinessDay>update()
            .eq("business_date", row.getBusinessDate())
            .set("start_at", replacement.start().toEpochMilli())
            .set("end_at", replacement.end().toEpochMilli())
            .set("zone_id", replacement.zone().getId())
            .set("boundary_time", replacement.boundary())
            .set("day_boundary_setting_id", replacement.settingId()));
    }

    private void reassignFuturePlans(LocalDate effective, List<DayBoundarySetting> proposed) {
        String from = effective.toString();
        StartBounds starts = planItems.startBounds(effective);
        if (starts == null) {
            return;
        }
        businessDays.fix(BusinessDayServiceImpl.calculatedDate(starts.earliest(), proposed));
        businessDays.fix(BusinessDayServiceImpl.calculatedDate(starts.latest(), proposed));
        days.publishPlanDestinations(from);
        planItems.reassignBusinessDates(effective);
    }

    private BusinessDaySettingsVO view(Instant now, LocalDate today, DayBoundarySetting setting) {
        ZoneId zone = ZoneId.of(setting.getZoneId());
        String offset = zone.getRules().getOffset(now).getId();
        String label = "UTC" + (offset.equals("Z") ? "+00:00" : offset) + " · "
            + zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE);
        BusinessDayConfigVO configuration = new BusinessDayConfigVO(setting.getBoundaryTime(),
            LocalDate.parse(setting.getEffectiveFromDate()), label, setting.getZoneId());
        return new BusinessDaySettingsVO(configuration, interval(businessDays.day(today)),
            interval(businessDays.day(today.plusDays(1))));
    }

    private static Day checkedDay(LocalDate date, List<DayBoundarySetting> proposed) {
        try {
            return BusinessDayServiceImpl.calculated(date, proposed);
        } catch (BusinessException invalid) {
            throw new BusinessException(CONFLICT, INVALID_INTERVAL, "业务日区间不合法");
        }
    }

    private static BusinessDayIntervalVO interval(Day day) {
        return new BusinessDayIntervalVO(day.date(),
            Math.toIntExact(Duration.between(day.start(), day.end()).toMinutes()),
            day.end().atZone(day.zone()).toOffsetDateTime(), day.start().atZone(day.zone()).toOffsetDateTime());
    }
}
