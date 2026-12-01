package com.planloom.settings.service.impl;

import com.planloom.config.ReadSnapshotCache;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.schedule.mapper.ScheduleTemplateVersionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionMapper;
import com.planloom.schedule.model.entity.ScheduleTemplateVersion;
import com.planloom.settings.mapper.BusinessDayMapper;
import com.planloom.settings.mapper.DayBoundarySettingMapper;
import com.planloom.settings.model.entity.BusinessDay;
import com.planloom.settings.model.entity.DayBoundarySetting;
import com.planloom.settings.model.enums.DayAction;
import com.planloom.settings.model.enums.DayBlockReason;
import com.planloom.settings.model.enums.DayRelation;
import com.planloom.settings.model.vo.BusinessDayVO;
import com.planloom.settings.model.vo.DayBlockedActionVO;
import com.planloom.settings.service.BusinessDayService;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.INVALID_LOCAL_TIME;

import static com.planloom.common.exception.ProblemCode.PLAN_ALREADY_PUBLISHED;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

/**
 * 根据已固化区间与日界配置历史解析业务日期，并保证过渡日与相邻区间衔接。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class BusinessDayServiceImpl implements BusinessDayService {
    /** 区分唯一命中和存量重叠区间所需的记录数。 */
    private static final int OVERLAPPING_INTERVALS = 2;
    private static final long UTC_DAY_MILLIS = TimeUnit.DAYS.toMillis(1);

    private final ReadSnapshotCache<LocalDate, List<BusinessDay>> recentDays;
    private final ReadSnapshotCache<LocalDate, List<DayBoundarySetting>> recentSettings;
    private final ScheduleTemplateVersionMapper versions;
    private final ScheduleExceptionMapper exceptions;
    private final Clock clock;
    private final BusinessDayMapper days;
    private final DayBoundarySettingMapper settings;

    @Override
    public LocalDate today() {
        return currentDate(clock.instant());
    }

    @Override
    public LocalDate currentDate(Instant now) {
        long instant = now.toEpochMilli();
        LocalDate utcDate = now.atZone(ZoneOffset.UTC).toLocalDate();
        BusinessDay existing = storedAt(utcDate, instant);
        if (existing != null) {
            return LocalDate.parse(existing.getBusinessDate());
        }
        List<DayBoundarySetting> configs = recentSettings.read(utcDate, utcDate, this::configurations);
        LocalDate date = now.atZone(ZoneId.of(configs.getLast().getZoneId())).toLocalDate();
        while (now.isBefore(calculated(date, configs).start())) {
            date = date.minusDays(1);
        }
        while (!now.isBefore(calculated(date, configs).end())) {
            date = date.plusDays(1);
        }
        return date;
    }

    private BusinessDay storedAt(LocalDate utcDate, long instant) {
        if (TransactionSynchronizationManager.isCurrentTransactionReadOnly()
            && instant >= Long.MIN_VALUE + UTC_DAY_MILLIS && instant <= Long.MAX_VALUE - UTC_DAY_MILLIS) {
            List<BusinessDay> rows = recentDays.read(utcDate, utcDate, () -> days.selectList(
                Wrappers.<BusinessDay>query()
                    .lt("start_at", utcDate.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())
                    .gt("end_at", utcDate.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli())));
            List<BusinessDay> matched =
                rows.stream().filter(row -> row.getStartAt() <= instant && row.getEndAt() > instant)
                    .limit(OVERLAPPING_INTERVALS).toList();
            if (matched.size() < OVERLAPPING_INTERVALS) {
                return matched.isEmpty() ? null : matched.getFirst();
            }
        }
        return days.selectOne(Wrappers.<BusinessDay>query().le("start_at", instant).gt("end_at", instant));
    }

    @Override
    public Day day(LocalDate date) {
        BusinessDay existing = days.selectById(date.toString());
        if (existing == null) {
            return calculated(date, configurations());
        }
        return stored(existing);
    }

    @Override
    public List<Day> days(LocalDate from, LocalDate to) {
        List<LocalDate> range = from.datesUntil(to.plusDays(1)).toList();
        Map<LocalDate, Day> intervals = days(Set.copyOf(range));
        return range.stream().map(intervals::get).toList();
    }

    @Override
    public Map<LocalDate, Day> days(Set<LocalDate> dates) {
        if (dates.isEmpty()) {
            return Map.of();
        }
        Map<LocalDate, BusinessDay> fixed = days.selectList(Wrappers.<BusinessDay>query()
            .in("business_date", dates.stream().map(LocalDate::toString).toList())).stream()
            .collect(Collectors.toMap(row -> LocalDate.parse(row.getBusinessDate()), Function.identity()));
        List<DayBoundarySetting> configs = configurations();
        return dates.stream().collect(Collectors.toMap(Function.identity(),
            date -> fixed.containsKey(date) ? stored(fixed.get(date)) : calculated(date, configs)));
    }

    private static Day stored(BusinessDay row) {
        return new Day(
            LocalDate.parse(row.getBusinessDate()),
            Instant.ofEpochMilli(row.getStartAt()),
            Instant.ofEpochMilli(row.getEndAt()),
            ZoneId.of(row.getZoneId()),
            row.getBoundaryTime(),
            row.getDayBoundarySettingId(),
            row.getPublishedAt() != null);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Day fix(LocalDate date) {
        BusinessDay first = days.selectOne(Wrappers.<BusinessDay>query()
            .select("business_date").orderByAsc("business_date").last("LIMIT 1"));
        if (first == null) {
            return insert(calculated(date, configurations()));
        }
        LocalDate earliest = LocalDate.parse(first.getBusinessDate());
        LocalDate latest = lastFixedDate();
        if (!date.isBefore(earliest) && !date.isAfter(latest)) {
            return day(date);
        }
        List<DayBoundarySetting> configs = configurations();
        boolean earlier = date.isBefore(earliest);
        LocalDate cursor = earlier ? earliest.minusDays(1) : latest.plusDays(1);
        while (ObjectUtil.notEqual(cursor, date)) {
            insert(calculated(cursor, configs));
            cursor = earlier ? cursor.minusDays(1) : cursor.plusDays(1);
        }
        return insert(calculated(date, configs));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void markPublished(LocalDate date, Instant now) {
        int written = days.update(Wrappers.<BusinessDay>update()
            .eq("business_date", date.toString())
            .isNull("published_at")
            .set("published_at", now.toEpochMilli()));
        if (written == 0) {
            throw new BusinessException(CONFLICT, PLAN_ALREADY_PUBLISHED, "该业务日期已有发布标记");
        }
    }

    @Override
    public BusinessDayVO businessDay(LocalDate date) {
        return businessDay(date, clock.instant());
    }

    @Override
    public BusinessDayVO businessDay(LocalDate date, Instant now) {
        return view(day(date), now);
    }

    @Override
    public BusinessDayVO businessDay(LocalDate date, Instant now, boolean scheduleConfigured) {
        return view(day(date), now, scheduleConfigured);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public BusinessDayVO freeze(LocalDate date) {
        return view(fix(date), clock.instant());
    }

    @Override
    public Instant resolve(String local, Integer offsetMinutes, ZoneId zone) {
        try {
            LocalDateTime dateTime = LocalDateTime.parse(local);
            List<ZoneOffset> offsets = zone.getRules().getValidOffsets(dateTime);
            ZoneOffset offset = offsetMinutes == null ? (offsets.isEmpty() ? null : offsets.getFirst())
                : ZoneOffset.ofTotalSeconds(offsetMinutes * 60);
            if (offset != null && offsets.contains(offset)) {
                return dateTime.toInstant(offset);
            }
        } catch (DateTimeException failure) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, INVALID_LOCAL_TIME, "无效的本地时间");
        }
        throw new BusinessException(UNPROCESSABLE_CONTENT, INVALID_LOCAL_TIME, "本地时间或偏移不适用于业务时区");
    }

    private BusinessDayVO view(Day day, Instant now) {
        return view(day, now, versions.exists(Wrappers.<ScheduleTemplateVersion>query()
            .eq("superseded", false).lt("effective_at", day.end().toEpochMilli()))
            || exceptions.hasEffectiveRevision(day.date().toString(), day.start().toEpochMilli(),
                day.end().toEpochMilli()));
    }

    private static BusinessDayVO view(Day day, Instant now, boolean scheduleConfigured) {
        DayRelation relation = now.isBefore(day.start()) ? DayRelation.FUTURE
            : now.isBefore(day.end()) ? DayRelation.TODAY : DayRelation.PAST;
        ArrayList<DayAction> allowed = new ArrayList<>();
        ArrayList<DayBlockedActionVO> blocked = new ArrayList<>();
        if (relation == DayRelation.FUTURE) {
            blocked.add(new DayBlockedActionVO(DayAction.CREATE_UNPLANNED_ACTIVITY, DayBlockReason.FUTURE_DATE));
        } else {
            allowed.add(DayAction.CREATE_UNPLANNED_ACTIVITY);
        }
        if (relation == DayRelation.PAST) {
            blocked.add(new DayBlockedActionVO(DayAction.CREATE_PLAN_ITEM, DayBlockReason.PLAN_LAYER_FROZEN));
        } else if (!day.published()) {
            blocked.add(new DayBlockedActionVO(DayAction.CREATE_PLAN_ITEM, DayBlockReason.NO_FORMAL_PLAN));
        } else {
            allowed.add(DayAction.CREATE_PLAN_ITEM);
        }
        return new BusinessDayVO(
            allowed,
            blocked,
            day.date(),
            day.end().atZone(day.zone()).toOffsetDateTime(),
            relation == DayRelation.PAST,
            relation,
            scheduleConfigured,
            day.start().atZone(day.zone()).toOffsetDateTime(),
            day.zone().getId());
    }

    private Day insert(Day day) {
        BusinessDay row = new BusinessDay();
        row.setBusinessDate(day.date().toString());
        row.setStartAt(day.start().toEpochMilli());
        row.setEndAt(day.end().toEpochMilli());
        row.setZoneId(day.zone().getId());
        row.setBoundaryTime(day.boundary());
        row.setDayBoundarySettingId(day.settingId());
        days.insert(row);
        return day;
    }

    LocalDate lastFixedDate() {
        BusinessDay last = days.selectOne(Wrappers.<BusinessDay>query()
            .select("business_date").orderByDesc("business_date").last("LIMIT 1"));
        return last == null ? null : LocalDate.parse(last.getBusinessDate());
    }

    List<DayBoundarySetting> configurations() {
        List<DayBoundarySetting> configs = settings.selectList(Wrappers.<DayBoundarySetting>query()
            .orderByAsc("effective_from_date"));
        if (configs.isEmpty()) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, ProblemCode.SERVICE_UNAVAILABLE, "规划空间数据库不可用");
        }
        return configs;
    }

    static Day calculated(LocalDate date, List<DayBoundarySetting> configs) {
        DayBoundarySetting previous = configuration(date.minusDays(1), configs);
        DayBoundarySetting current = configuration(date, configs);
        ZoneId zone = ZoneId.of(current.getZoneId());
        Instant start = date.atTime(LocalTime.parse(previous.getBoundaryTime()))
            .atZone(ZoneId.of(previous.getZoneId())).toInstant();
        Instant end = date.plusDays(1).atTime(LocalTime.parse(current.getBoundaryTime())).atZone(zone).toInstant();
        if (!end.isAfter(start)) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "业务日区间无效");
        }
        return new Day(date, start, end, zone, current.getBoundaryTime(), current.getId(), false);
    }

    static DayBoundarySetting configuration(LocalDate date, List<DayBoundarySetting> configs) {
        for (DayBoundarySetting config : configs.reversed()) {
            if (date.toString().compareTo(config.getEffectiveFromDate()) >= 0) {
                return config;
            }
        }
        return configs.getFirst();
    }
}
