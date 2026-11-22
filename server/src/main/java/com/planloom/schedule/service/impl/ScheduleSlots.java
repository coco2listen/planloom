package com.planloom.schedule.service.impl;

import com.planloom.settings.service.BusinessDayService;
import com.planloom.common.exception.BusinessException;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import com.planloom.schedule.model.vo.CoverageIssueVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.vo.ScheduleTemplateSlotVO;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.ScheduleTemplateSlot;
import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import com.planloom.settings.model.vo.BusinessDayExceptionIssueVO;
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

/**
 * 按业务日起止解析作息时段，并检查作息模板和作息例外的覆盖范围。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
@RequiredArgsConstructor
class ScheduleSlots {
    /**
     * 作息时段本地端点的分钟精度格式。
     */
    private static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");
    /**
     * 作息模板钟面的一天分钟数，供循环切分使用。
     */
    private static final int DAY = 1440;
    private final BusinessDayService businessDays;

    /**
     * 解析后的作息例外时段和覆盖诊断，供有效作息与日界变更校验使用。
     *
     * @author silas
     * @since 2026-11-20
     */
    record Resolution(List<EffectiveSlotVO> slots, List<BusinessDayExceptionIssueVO> issues) {
    }

    /**
     * 已解析实际起止时刻、仍保留原始活动属性的作息例外时段。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ResolvedSlot(Instant start, Instant end, ScheduleExceptionSlot slot) {
    }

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
            } else if (entry.start().isBefore(cursor)) {
                issues.add(issue(BusinessDayExceptionIssueKind.OVERLAP,
                    local(entry.start(), day.zone()), local(cursor, day.zone())));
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
                slot.getFixedOccupied(),
                EffectiveScheduleSource.EXCEPTION,
                null,
                null));
        }
        return new Resolution(output, issues);
    }

    List<EffectiveSlotVO> effectiveTemplate(List<ScheduleTemplateSlot> slots, Day day,
        EffectiveScheduleSource source, LongFunction<ActivityTagRefVO> tags) {
        ArrayList<EffectiveSlotVO> resolved = new ArrayList<>();
        ZoneId zone = day.zone();
        LocalDate first = day.start().atZone(zone).toLocalDate().minusDays(1);
        LocalDate last = day.end().atZone(zone).toLocalDate();
        for (LocalDate date = first; !date.isAfter(last); date = date.plusDays(1)) {
            for (ScheduleTemplateSlot slot : slots) {
                LocalTime startTime = LocalTime.parse(slot.getStartTime());
                LocalTime endTime = LocalTime.parse(slot.getEndTime());
                LocalDate endDate = endTime.isAfter(startTime) ? date : date.plusDays(1);
                Instant originalStart = templateEndpoint(date.atTime(startTime), zone);
                Instant originalEnd = templateEndpoint(endDate.atTime(endTime), zone);
                boolean continued = originalStart.isBefore(day.start());
                boolean continues = originalEnd.isAfter(day.end());
                Instant start = continued ? day.start() : originalStart;
                Instant end = continues ? day.end() : originalEnd;
                if (end.isAfter(start)) {
                    resolved.add(slot(
                        start,
                        end,
                        zone,
                        false,
                        false,
                        tags.apply(slot.getActivityTagId()),
                        slot.getActivityName(),
                        slot.getFixedOccupied(),
                        source,
                        continued ? slot.getStartTime() : null,
                        continues ? slot.getEndTime() : null));
                }
            }
        }
        return resolved.stream().sorted(Comparator.comparing(slot -> slot.timeRange().startAt().toInstant())).toList();
    }

    List<EffectiveSlotVO> segment(List<EffectiveSlotVO> resolved, Instant start, Instant end, Day day) {
        ArrayList<EffectiveSlotVO> output = new ArrayList<>();
        Instant cursor = start;
        for (EffectiveSlotVO source : resolved) {
            Instant originalStart = source.timeRange().startAt().toInstant();
            Instant originalEnd = source.timeRange().endAt().toInstant();
            Instant clippedStart = originalStart.isBefore(start) ? start : originalStart;
            Instant clippedEnd = originalEnd.isAfter(end) ? end : originalEnd;
            if (!clippedEnd.isAfter(clippedStart)) {
                continue;
            }
            if (clippedStart.isAfter(cursor)) {
                output.add(gap(cursor, clippedStart, day.zone()));
            }
            boolean left = clippedStart.equals(originalStart);
            boolean right = clippedEnd.equals(originalEnd);
            output.add(slot(clippedStart, clippedEnd, day.zone(), left && source.anchoredStart(),
                right && source.anchoredEnd(), source.activityTag(), source.activityName(), source.fixedOccupied(),
                source.source(), left ? source.continuedFrom() : null, right ? source.continuesUntil() : null));
            cursor = clippedEnd;
        }
        if (end.isAfter(cursor)) {
            output.add(gap(cursor, end, day.zone()));
        }
        return output;
    }

    private static EffectiveSlotVO gap(Instant start, Instant end, ZoneId zone) {
        return slot(start, end, zone, false, false, null, null, false, EffectiveScheduleSource.UNSCHEDULED, null, null);
    }

    List<CoverageIssueVO> overlaps(List<ScheduleTemplateSlot> slots, Integer weekday) {
        int[] occupancy = new int[DAY];
        for (ScheduleTemplateSlot slot : slots) {
            int start = minute(slot.getStartTime());
            int duration = duration(slot);
            for (int minute = 0; minute < duration; minute++) {
                occupancy[(start + minute) % DAY]++;
            }
        }
        List<CoverageIssueVO> issues = new ArrayList<>();
        for (int minute = 0; minute < DAY;) {
            int start = minute++;
            if (occupancy[start] <= 1) {
                continue;
            }
            while (minute < DAY && occupancy[minute] > 1) {
                minute++;
            }
            issues.add(new CoverageIssueVO(CoverageIssueKind.OVERLAP,
                clockTime(start), clockTime(minute), weekday, null));
        }
        return issues;
    }

    static int duration(ScheduleTemplateSlot slot) {
        int elapsed = Math.floorMod(minute(slot.getEndTime()) - minute(slot.getStartTime()), DAY);
        return elapsed == 0 ? DAY : elapsed;
    }

    static ScheduleTemplateSlotVO templateSlot(ScheduleTemplateSlot slot, ActivityTagRefVO tag) {
        // 相同起止时间覆盖完整一天，结束点落在次日。
        boolean crossesMidnight = slot.getEndTime().compareTo(slot.getStartTime()) <= 0;
        return new ScheduleTemplateSlotVO(
            slot.getStartTime(),
            slot.getEndTime(),
            crossesMidnight,
            tag,
            slot.getActivityName(),
            slot.getFixedOccupied(),
            allocatable(tag, slot.getFixedOccupied()));
    }

    static boolean allocatable(ActivityTagRefVO tag, boolean fixed) {
        return tag != null && tag.category() == ActivityTagCategory.TASK && !fixed;
    }

    private static Instant templateEndpoint(LocalDateTime time, ZoneId zone) {
        ZoneOffsetTransition transition = zone.getRules().getTransition(time);
        // 作息模板中的缺失本地分钟没有实际长度，整段缺口共享同一实际时刻。
        return transition != null && transition.isGap() ? transition.getInstant() : time.atZone(zone).toInstant();
    }

    private Instant exceptionEndpoint(String local, Integer offset, Instant anchor, ZoneId zone) {
        if (local == null) {
            return anchor;
        }
        return businessDays.resolve(local, offset, zone);
    }

    private static BusinessDayExceptionIssueVO issue(BusinessDayExceptionIssueKind kind, String start, String end) {
        return new BusinessDayExceptionIssueVO(end, kind, start);
    }

    private static EffectiveSlotVO slot(Instant start, Instant end, ZoneId zone, boolean anchoredStart,
        boolean anchoredEnd, ActivityTagRefVO tag, String name, boolean fixed, EffectiveScheduleSource source,
        String continuedFrom, String continuesUntil) {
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
            allocatable(tag, fixed),
            source,
            continuedFrom,
            continuesUntil);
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
