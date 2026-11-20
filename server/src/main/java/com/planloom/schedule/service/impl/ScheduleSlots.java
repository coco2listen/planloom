package com.planloom.schedule.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.planloom.common.exception.BusinessException;
import com.planloom.generated.model.ActivityTagCategory;
import com.planloom.generated.model.ActivityTagRefVO;
import com.planloom.generated.model.BusinessDayExceptionIssueKind;
import com.planloom.generated.model.BusinessDayExceptionIssueVO;
import com.planloom.generated.model.CoverageIssueKind;
import com.planloom.generated.model.CoverageIssueVO;
import com.planloom.generated.model.CoverageVO;
import com.planloom.generated.model.EffectiveSlotVO;
import com.planloom.generated.model.LocalDateTimeDTO;
import com.planloom.generated.model.TimeRange;
import com.planloom.generated.model.WeekTemplateSlotVO;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.WeekTemplateSlot;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.zone.ZoneOffsetTransition;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.LongFunction;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
class ScheduleSlots {
    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");
    private static final int DAY = 1440;
    private static final int WEEK = 7 * DAY;
    private final BusinessDayService businessDays;

    record Resolution(List<EffectiveSlotVO> slots, List<BusinessDayExceptionIssueVO> issues) {}
    record ResolvedSlot(Instant start, Instant end, ScheduleExceptionSlot slot) {}

    Resolution resolveException(List<ScheduleExceptionSlot> slots, Day day, LongFunction<ActivityTagRefVO> tags) {
        ArrayList<ResolvedSlot> resolved = new ArrayList<>();
        ArrayList<BusinessDayExceptionIssueVO> issues = new ArrayList<>();
        for (ScheduleExceptionSlot slot : slots) {
            try {
                Instant start = exceptionEndpoint(
                        slot.getStartLocal(),
                        slot.getStartOffsetMinutes(),
                        day.start(),
                        day.zone());
                Instant end = exceptionEndpoint(slot.getEndLocal(), slot.getEndOffsetMinutes(), day.end(), day.zone());
                if (!end.isAfter(start)) {
                    issues.add(issue(
                            BusinessDayExceptionIssueKind.ZERO_LENGTH,
                            slot.getStartLocal(),
                            slot.getEndLocal()));
                } else {
                    resolved.add(new ResolvedSlot(start, end, slot));
                }
            } catch (BusinessException invalidOffset) {
                issues.add(issue(
                        BusinessDayExceptionIssueKind.INVALID_OFFSET,
                        slot.getStartLocal(),
                        slot.getEndLocal()));
            }
        }
        if (!issues.isEmpty()) {
            return new Resolution(List.of(), issues);
        }
        resolved.sort(Comparator.comparing(ResolvedSlot::start).thenComparing(ResolvedSlot::end));
        ArrayList<EffectiveSlotVO> output = new ArrayList<>();
        Instant cursor = day.start();
        for (ResolvedSlot entry : resolved) {
            if (entry.start().isBefore(day.start()) || entry.end().isAfter(day.end())) {
                issues.add(issue(BusinessDayExceptionIssueKind.NOT_COVERED,
                        local(entry.start(), day.zone()), local(entry.end(), day.zone())));
            } else if (ObjectUtil.notEqual(entry.start(), cursor)) {
                boolean overlap = entry.start().isBefore(cursor);
                issues.add(issue(overlap ? BusinessDayExceptionIssueKind.OVERLAP : BusinessDayExceptionIssueKind.GAP,
                        local(overlap ? entry.start() : cursor, day.zone()),
                        local(overlap ? cursor : entry.start(), day.zone())));
            }
            if (entry.end().isAfter(cursor)) {
                cursor = entry.end();
            }
            ScheduleExceptionSlot slot = entry.slot();
            output.add(slot(
                    entry.start(),
                    entry.end(),
                    day.zone(),
                    slot.getStartLocal() == null,
                    slot.getEndLocal() == null,
                    tags.apply(slot.getActivityTagId()),
                    slot.getActivityName(),
                    slot.getFixedOccupied()));
        }
        if (ObjectUtil.notEqual(cursor, day.end())) {
            issues.add(issue(
                    BusinessDayExceptionIssueKind.NOT_COVERED,
                    local(cursor, day.zone()),
                    local(day.end(), day.zone())));
        }
        return new Resolution(output, issues);
    }

    List<EffectiveSlotVO> effectiveTemplate(List<WeekTemplateSlot> slots, Day day, LongFunction<ActivityTagRefVO> tags) {
        ArrayList<EffectiveSlotVO> resolved = new ArrayList<>();
        ZoneId zone = day.zone();
        LocalDate first = day.start().atZone(zone).toLocalDate().minusDays(1);
        LocalDate last = day.end().atZone(zone).toLocalDate();
        for (LocalDate date = first; !date.isAfter(last); date = date.plusDays(1)) {
            int weekday = date.getDayOfWeek().getValue();
            for (WeekTemplateSlot slot : slots) {
                if (slot.getWeekday() != weekday) {
                    continue;
                }
                LocalTime startTime = LocalTime.parse(slot.getStartTime());
                LocalTime endTime = LocalTime.parse(slot.getEndTime());
                LocalDate endDate = endTime.isAfter(startTime) ? date : date.plusDays(1);
                Instant start = templateEndpoint(date.atTime(startTime), zone);
                Instant end = templateEndpoint(endDate.atTime(endTime), zone);
                start = start.isBefore(day.start()) ? day.start() : start;
                end = end.isAfter(day.end()) ? day.end() : end;
                if (end.isAfter(start)) {
                    resolved.add(slot(
                            start,
                            end,
                            zone,
                            false,
                            false,
                            tags.apply(slot.getActivityTagId()),
                            slot.getActivityName(),
                            slot.getFixedOccupied()));
                }
            }
        }
        return resolved.stream().sorted(Comparator.comparing(slot -> slot.getTimeRange().getStartAt().toInstant())).toList();
    }

    CoverageVO coverage(List<WeekTemplateSlot> slots) {
        int[] occupancy = new int[WEEK];
        for (WeekTemplateSlot slot : slots) {
            int start = minute(slot.getStartTime());
            int duration = duration(slot);
            int offset = (slot.getWeekday() - 1) * DAY + start;
            for (int minute = 0; minute < duration; minute++) {
                occupancy[(offset + minute) % WEEK]++;
            }
        }
        List<CoverageIssueVO> issues = new ArrayList<>();
        for (int position = 0; position < WEEK;) {
            int kind = Integer.compare(occupancy[position], 1);
            int start = position++;
            int nextDay = ((start / DAY) + 1) * DAY;
            while (position < nextDay && Integer.compare(occupancy[position], 1) == kind) {
                position++;
            }
            if (kind != 0) {
                issues.add(new CoverageIssueVO(kind < 0 ? CoverageIssueKind.GAP : CoverageIssueKind.OVERLAP,
                        clockTime(start), clockTime(position)).weekday(start / DAY + 1));
            }
        }
        return new CoverageVO(issues.isEmpty(), issues);
    }

    static int duration(WeekTemplateSlot slot) {
        int elapsed = Math.floorMod(minute(slot.getEndTime()) - minute(slot.getStartTime()), DAY);
        return elapsed == 0 ? DAY : elapsed;
    }

    static WeekTemplateSlotVO templateSlot(WeekTemplateSlot slot, ActivityTagRefVO tag) {
        // 相同起止时间覆盖完整一天，结束点落在次日。
        boolean crossesMidnight = slot.getEndTime().compareTo(slot.getStartTime()) <= 0;
        return new WeekTemplateSlotVO(
                slot.getWeekday(),
                slot.getStartTime(),
                slot.getEndTime(),
                crossesMidnight,
                tag,
                slot.getActivityName(),
                slot.getFixedOccupied(),
                allocatable(tag, slot.getFixedOccupied()));
    }

    static boolean allocatable(ActivityTagRefVO tag, boolean fixed) {
        return tag.getCategory() == ActivityTagCategory.TASK && !fixed;
    }

    private static Instant templateEndpoint(LocalDateTime time, ZoneId zone) {
        ZoneOffsetTransition transition = zone.getRules().getTransition(time);
        // 周模板中的缺失本地分钟没有实际长度，整段缺口共享同一实际时刻。
        return transition != null && transition.isGap() ? transition.getInstant() : time.atZone(zone).toInstant();
    }

    private Instant exceptionEndpoint(String local, Integer offset, Instant anchor, ZoneId zone) {
        if (local == null) {
            return anchor;
        }
        return businessDays.resolve(new LocalDateTimeDTO(local).offsetMinutes(offset), zone);
    }

    private static BusinessDayExceptionIssueVO issue(BusinessDayExceptionIssueKind kind, String start, String end) {
        return new BusinessDayExceptionIssueVO(kind).start(start).end(end);
    }

    private static EffectiveSlotVO slot(Instant start, Instant end, ZoneId zone, boolean anchoredStart,
            boolean anchoredEnd, ActivityTagRefVO tag, String name, boolean fixed) {
        TimeRange time = new TimeRange(start.atZone(zone).toOffsetDateTime(), end.atZone(zone).toOffsetDateTime());
        return new EffectiveSlotVO(
                time,
                local(start, zone),
                local(end, zone),
                anchoredStart,
                anchoredEnd,
                tag,
                name,
                fixed,
                allocatable(tag, fixed));
    }

    private static String local(Instant instant, ZoneId zone) {
        return LOCAL.format(instant.atZone(zone));
    }

    private static int minute(String time) {
        return LocalTime.parse(time).toSecondOfDay() / 60;
    }

    private static String clockTime(int minute) {
        return LocalTime.ofSecondOfDay((minute % DAY) * 60L).toString();
    }
}
