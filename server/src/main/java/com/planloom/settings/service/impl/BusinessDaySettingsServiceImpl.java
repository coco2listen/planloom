package com.planloom.settings.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.mapper.DayBoundaryWriteMapper;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.model.entity.DayBoundaryWrite;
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
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.INVALID_INTERVAL;
import static com.planloom.common.exception.ProblemCode.NO_CHANGE;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_EXCEPTION_INVALID;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.common.exception.ProblemCode.VERSION_CONFLICT;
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
    /** 日界与时区更新的审计操作标识。 */
    private static final String UPDATE = "updateBusinessDaySettings";
    /** 新的业务日界只接受整点。 */
    private static final String WHOLE_HOUR = "([01][0-9]|2[0-3]):00";

    private final Clock clock;
    private final BusinessDayServiceImpl businessDays;
    private final DayBoundarySettingMapper settings;
    private final DayBoundaryWriteMapper writes;
    private final ScheduleService schedule;
    private final AuditService audit;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now) {
        LocalDate day = now.atZone(zone).toLocalDate();
        if (now.isBefore(day.atTime(boundary).atZone(zone).toInstant())) {
            day = day.minusDays(1);
        }
        insertSetting(day, zone.getId(), boundary.toString(), operationId, now);
    }

    @Override
    public BusinessDaySettingsVO read(boolean mcp) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        DayBoundarySetting lastSaved = configs.getLast();
        return new BusinessDaySettingsVO(mcp ? List.of() : List.of(BusinessDaySettingsAction.CHANGE), List.of(),
            view(current, now), interval(businessDays.day(today)), view(lastSaved, now),
            interval(businessDays.day(today.plusDays(1))), version(revision(), current != lastSaved));
    }

    @Override
    public BusinessDaySettingsOutcomeVO readUpdateResult(String key, UpdateBusinessDaySettingsDTO request) {
        AuditService.Replay<BusinessDaySettingsOutcomeVO> replay = audit.replay(key, UPDATE, false, request, null,
            record -> replayOutcome(record.operationId()));
        return replay == null ? null : replay.body();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public BusinessDaySettingsOutcomeVO update(@Nullable String key, UpdateBusinessDaySettingsDTO request) {
        Instant now = clock.instant();
        BusinessDaySettingsOutcomeVO replay = key == null ? null : readUpdateResult(key, request);
        if (replay != null) {
            return replay;
        }

        LocalDate today = businessDays.currentDate(now);
        List<DayBoundarySetting> configs = businessDays.configurations();
        DayBoundarySetting current = BusinessDayServiceImpl.configuration(today, configs);
        DayBoundarySetting lastSaved = configs.getLast();
        boolean pending = current != lastSaved;
        long revision = revision();
        long version = version(revision, pending);
        if (request.baseVersion() != version) {
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "业务日期设置已更新，请读回当前配置",
                problem -> problem.setCurrentVersion(version));
        }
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
            return record(key, request, now, revision, lastSaved.getId(), audit.operation(UPDATE, false, now),
                BusinessDaySettingsOutcome.SCHEDULED, pendingDate);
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

        long operation = audit.operation(UPDATE, false, now);
        long resourceId = current.getId();
        if (pending) {
            settings.deleteById(lastSaved.getId());
        }
        if (initial) {
            current.setEffectiveFromDate(effective.toString());
            current.setZoneId(request.zoneId());
            current.setBoundaryTime(request.boundaryTime());
            current.setOperationId(operation);
            current.setCreatedAt(now.toEpochMilli());
            settings.updateById(current);
        } else if (!cancelling) {
            resourceId = insertSetting(effective, request.zoneId(), request.boundaryTime(), operation, now);
        }
        schedule.reanchorPendingSchedule(now);
        BusinessDaySettingsOutcome outcome = cancelling ? BusinessDaySettingsOutcome.CANCELLED
            : initial ? BusinessDaySettingsOutcome.IMMEDIATE : BusinessDaySettingsOutcome.SCHEDULED;
        return record(key, request, now, revision + 1, resourceId, operation, outcome, effective);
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

    private BusinessDaySettingsOutcomeVO record(@Nullable String key, UpdateBusinessDaySettingsDTO request, Instant now,
        long revision, long resourceId, long operationId, BusinessDaySettingsOutcome outcome, LocalDate effective) {
        DayBoundaryWrite saved = new DayBoundaryWrite();
        saved.setOperationId(operationId);
        saved.setRevision(revision);
        saved.setOutcome(outcome);
        saved.setEffectiveFromDate(effective.toString());
        writes.insert(saved);
        audit.record(key, UPDATE, false, request, null, 200, "DAY_BOUNDARY_SETTING", resourceId, operationId, now);
        return new BusinessDaySettingsOutcomeVO(outcome, effective);
    }

    private BusinessDaySettingsOutcomeVO replayOutcome(long operationId) {
        DayBoundaryWrite saved = writes.selectById(operationId);
        return new BusinessDaySettingsOutcomeVO(saved.getOutcome(), LocalDate.parse(saved.getEffectiveFromDate()));
    }

    private long revision() {
        DayBoundaryWrite latest = writes.selectOne(Wrappers.<DayBoundaryWrite>query().select("revision")
            .orderByDesc("revision").last("LIMIT 1"));
        return latest == null ? 0 : latest.getRevision();
    }

    private static long version(long revision, boolean pending) {
        // 未发生写入时，待生效配置成为当前配置也会使旧编辑失效。
        return 2 * revision + (pending ? 0 : 1);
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

    private long insertSetting(LocalDate date, String zoneId, String boundaryTime, long operationId, Instant now) {
        DayBoundarySetting row = setting(date, zoneId, boundaryTime);
        row.setOperationId(operationId);
        row.setCreatedAt(now.toEpochMilli());
        settings.insert(row);
        return row.getId();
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
