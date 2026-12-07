package com.planloom.schedule.service;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemActivityTagReferences;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.common.patch.FieldEdits;
import com.planloom.repetition.model.vo.RepetitionResponseVO.RepetitionSettingsVO;
import com.planloom.schedule.mapper.ActivityTagMapper;
import com.planloom.schedule.mapper.ScheduleExceptionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionSlotMapper;
import com.planloom.schedule.mapper.ScheduleTemplateSlotMapper;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.ExceptionSlotDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.ScheduleTemplateSlotDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ScheduleRequestDTO.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.entity.ActivityTag;
import com.planloom.schedule.model.entity.ScheduleException;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.ScheduleTemplateSlot;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagAction;
import com.planloom.schedule.model.enums.ScheduleEnums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ScheduleEnums.ColorKey;
import com.planloom.schedule.model.enums.ScheduleEnums.CoverageIssueKind;
import com.planloom.schedule.model.enums.ScheduleEnums.EffectiveScheduleSource;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagListVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ActivityTagVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.BudgetVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.CoverageIssueVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.DayBoundaryVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.EffectiveSlotVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleTemplateSlotVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.ScheduleTemplateVO;
import com.planloom.schedule.model.vo.ScheduleResponseVO.TagMinutesVO;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.settings.model.enums.SettingsEnums.BusinessDayExceptionIssueKind;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDayExceptionIssueVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.service.GlobalSettingService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.zone.ZoneOffsetTransition;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_IN_USE;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_NAME_TAKEN;
import static com.planloom.common.exception.ProblemCode.ACTIVITY_TAG_UNAVAILABLE;
import static com.planloom.common.exception.ProblemCode.DATE_NOT_OPEN;
import static com.planloom.common.exception.ProblemCode.FIELD_LOCKED;
import static com.planloom.common.exception.ProblemCode.FIELD_NOT_APPLICABLE;
import static com.planloom.common.exception.ProblemCode.INVALID_LOCAL_TIME;
import static com.planloom.common.exception.ProblemCode.INVALID_STATUS_TRANSITION;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_COVERAGE_INVALID;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_EXCEPTION_EXISTS;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class ScheduleService {
    private static final int MAX_EFFECTIVE_DATE_SPAN = 30;
    private static final int MINUTES_PER_DAY = 1440;
    private static final int SECONDS_PER_MINUTE = 60;
    private static final int LOCAL_TIME_OFFSET = 11;
    private static final DateTimeFormatter LOCAL_FMT = DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm");
    private static final String SLEEP_CODE = "SLEEP";
    private static final String TAG_NAME_COLUMN = "name";

    private final Clock clock;
    private final BusinessDayService businessDays;
    private final ActivityTagMapper tags;
    private final ScheduleTemplateSlotMapper templateSlots;
    private final ScheduleExceptionMapper exceptions;
    private final ScheduleExceptionSlotMapper exceptionSlots;
    private final GlobalSettingService preferences;

    public EffectiveScheduleDayVO effectiveDay(LocalDate date) {
        return effectiveWindow(date, date).getFirst();
    }

    public ScheduleExceptionVO dayException(LocalDate date, Instant now) {
        ScheduleException row = exceptions.selectOne(Wrappers.<ScheduleException>query()
            .eq("business_date", date.toString()));
        return row == null ? null : exceptionView(row, businessDays.currentDate(now));
    }

    public List<LocalDate> invalidExceptionDates(LocalDate from, Function<LocalDate, Day> resolveDay) {
        List<ScheduleException> affected = exceptions.selectList(Wrappers.<ScheduleException>query()
            .ge("business_date", from.toString()).orderByAsc("business_date"));
        Map<Long, List<ScheduleExceptionSlot>> entries = slotsByException(affected);
        List<LocalDate> invalid = new ArrayList<>();
        for (ScheduleException row : affected) {
            LocalDate date = LocalDate.parse(row.getBusinessDate());
            if (!resolveException(entries.getOrDefault(row.getId(), List.of()), resolveDay.apply(date),
                ignored -> null).issues().isEmpty()) {
                invalid.add(date);
            }
        }
        return invalid;
    }

    public EffectiveScheduleVO effective(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(MAX_EFFECTIVE_DATE_SPAN))) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "只可读取连续 31 个业务日期");
        }
        GlobalSetting s = preferences.read();
        return new EffectiveScheduleVO(effectiveWindow(from, to), s.getFocusMinutes(),
            s.getRestMinutes(), s.getResearchAdviceEnabled());
    }

    public ActivityTagVO tag(String id) {
        return tagView(requireTag(id));
    }

    public Map<Long, ActivityTagVO> tags(Set<Long> ids) {
        return ids.isEmpty() ? Map.of() : tags.selectByIds(ids).stream()
            .collect(Collectors.toMap(ActivityTag::getId, ScheduleService::tagView));
    }

    public Map<Long, ActivityTagRefVO> tagReferences(Set<Long> ids) {
        return ids.isEmpty() ? Map.of() : tags.selectByIds(ids).stream()
            .collect(Collectors.toMap(ActivityTag::getId, ScheduleService::reference));
    }

    public ActivityTagRefVO tagRef(String id) {
        return reference(requireTag(id));
    }

    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled) {
        List<ActivityTag> records = tags.selectList(Wrappers.<ActivityTag>query()
            .eq(category != null, "category", category == null ? null : category.name())
            .isNull(!includeDisabled, "disabled_at").orderByDesc("builtin_code IS NOT NULL").orderByAsc("id"));
        return new ActivityTagListVO(records.stream().map(ScheduleService::tagView).toList(), records.size());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO createTag(CreateActivityTagDTO request) {
        Instant now = clock.instant();
        ActivityTagCategory category = request.category();
        requireLife(category, request.includeInPlan());
        String name = validName(request.name());
        uniqueName(name, null);
        ActivityTag tag = new ActivityTag();
        tag.setName(name);
        tag.setCategory(category.name());
        tag.setColorKey(request.colorKey().wireValue());
        tag.setIncludeInPlan(Boolean.TRUE.equals(request.includeInPlan()));
        tag.setCreatedAt(now.toEpochMilli());
        tag.setUpdatedAt(now.toEpochMilli());
        tags.insert(tag);
        return tagView(tag);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO updateTag(String id, UpdateActivityTagDTO request) {
        ActivityTag row = requireTag(id);
        String name = request.name() == null ? null : validName(request.name());
        String color = request.colorKey() == null ? null : request.colorKey().wireValue();
        Boolean include = request.includeInPlan();
        requireLife(ActivityTagCategory.fromValue(row.getCategory()), include);
        if (Boolean.TRUE.equals(include) && SLEEP_CODE.equals(row.getBuiltinCode())) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, FIELD_NOT_APPLICABLE, "睡眠仅用于作息展示");
        }
        ArrayList<FieldError> locked = new ArrayList<>();
        if (row.getBuiltinCode() != null) {
            if (name != null) {
                locked.add(new FieldError("name", "内置标签名称固定"));
            }
            if (color != null) {
                locked.add(new FieldError("colorKey", "内置标签颜色固定"));
            }
        }
        if (!locked.isEmpty()) {
            throw new BusinessException(CONFLICT, FIELD_LOCKED, "内置活动标签的名称和颜色不可修改",
                problem -> problem.setLockedFields(locked));
        }
        FieldEdits fields = new FieldEdits();
        fields.submit("name", row.getName(), name);
        fields.submitNullable("colorKey", row.getColorKey(),
            color == null ? JsonNullable.undefined() : JsonNullable.of(color));
        fields.submit("includeInPlan", row.getIncludeInPlan(), include);
        fields.requireSubmitted();
        if (name != null && row.getDisabledAt() == null) {
            uniqueName(name, row.getId());
        }
        if (fields.changed()) {
            if (name != null) {
                row.setName(name);
            }
            if (color != null) {
                row.setColorKey(color);
            }
            if (include != null) {
                row.setIncludeInPlan(include);
            }
            row.setUpdatedAt(clock.millis());
            requireUpdated(tags.updateById(row));
        }
        return tagView(row);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO setTagEnabled(String id, boolean enabled) {
        ActivityTag row = requireTag(id);
        Instant now = clock.instant();
        if (enabled == (row.getDisabledAt() == null)) {
            throw new BusinessException(CONFLICT, INVALID_STATUS_TRANSITION, "活动标签已处于该状态");
        }
        if (enabled) {
            uniqueName(row.getName(), row.getId());
        } else {
            int templateCount = Math.toIntExact(templateSlots.selectCount(Wrappers.<ScheduleTemplateSlot>query()
                .eq("activity_tag_id", row.getId())));
            List<LocalDate> dates = exceptions.referencedDates(row.getId(), businessDays.currentDate(now).toString())
                .stream().map(LocalDate::parse).toList();
            if (templateCount > 0 || !dates.isEmpty()) {
                throw new BusinessException(CONFLICT, ACTIVITY_TAG_IN_USE, "活动标签仍被作息引用",
                    p -> p.setActivityTagReferences(new ProblemActivityTagReferences(templateCount, dates)));
            }
        }
        row.setDisabledAt(enabled ? null : now.toEpochMilli());
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(tags.updateById(row));
        return tagView(row);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleSettingsVO updateSettings(UpdateScheduleSettingsDTO request) {
        GlobalSetting row = preferences.read();
        FieldEdits fields = new FieldEdits();
        Integer focus = fields.submit("focusMinutes", row.getFocusMinutes(), request.focusMinutes());
        Integer rest = fields.submit("restMinutes", row.getRestMinutes(), request.restMinutes());
        Boolean research = fields.submit("researchAdviceEnabled", row.getResearchAdviceEnabled(),
            request.researchAdviceEnabled());
        fields.requireSubmitted();
        if (!focus.equals(row.getFocusMinutes()) || !rest.equals(row.getRestMinutes())) {
            preferences.updateFocusCycle(focus, rest);
        }
        if (!research.equals(row.getResearchAdviceEnabled())) {
            preferences.updateResearchAdvice(research);
        }
        return new ScheduleSettingsVO(focus, rest, research);
    }

    public SchedulePageVO page() {
        List<ScheduleTemplateSlot> template = templateRows();
        Day day = businessDays.day(businessDays.today());
        List<ActivityTag> allTags = tags.selectList(Wrappers.<ActivityTag>query()
            .orderByDesc("builtin_code IS NOT NULL").orderByAsc("id"));
        Map<Long, ActivityTagRefVO> refs =
            allTags.stream().collect(Collectors.toMap(ActivityTag::getId, ScheduleService::reference));
        GlobalSetting s = preferences.read();
        return new SchedulePageVO(!template.isEmpty(), new DayBoundaryVO(day.boundary(), day.zone().getId()),
            template.isEmpty() ? null : templateView(template, refs::get),
            allTags.stream().map(ScheduleService::tagView).toList(),
            new ScheduleSettingsVO(s.getFocusMinutes(), s.getRestMinutes(), s.getResearchAdviceEnabled()),
            new RepetitionSettingsVO(0L, s.getIntervalDays1(), s.getIntervalDays2(), s.getIntervalDays3(),
                s.getIntervalDays4(), s.getIntervalDays5()));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleTemplateVO saveTemplate(SaveScheduleTemplateDTO request) {
        Set<Long> active =
            activeTags(request.baseSlots().stream().map(ScheduleTemplateSlotDTO::activityTagId).toList());
        List<ScheduleTemplateSlot> draft = new ArrayList<>(request.baseSlots().size());
        for (ScheduleTemplateSlotDTO dto : request.baseSlots()) {
            ScheduleTemplateSlot row = new ScheduleTemplateSlot();
            row.setStartTime(dto.startTime());
            row.setEndTime(dto.endTime());
            row.setActivityTagId(activeTag(dto.activityTagId(), active));
            row.setFixedOccupied(dto.fixedOccupied());
            draft.add(row);
        }
        List<CoverageIssueVO> issues = templateOverlaps(draft);
        if (!issues.isEmpty()) {
            throw coverageFailure(issues);
        }
        templateSlots.delete(Wrappers.<ScheduleTemplateSlot>query());
        draft.forEach(templateSlots::insert);
        return templateView(templateRows(), slotReferences(draft.stream(), Stream.empty()));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO createException(CreateScheduleExceptionDTO request) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        LocalDate date = request.businessDate();
        checkExceptionDate(date, today);
        ScheduleException existing = exceptions.selectOne(Wrappers.<ScheduleException>query()
            .eq("business_date", date.toString()));
        if (existing != null) {
            String existingId = existing.getId().toString();
            throw new BusinessException(CONFLICT, SCHEDULE_EXCEPTION_EXISTS, "该业务日期已有作息例外",
                problem -> problem.setExistingScheduleExceptionId(existingId));
        }
        Day day = businessDays.day(date);
        List<ScheduleExceptionSlot> draft = exceptionDraft(request.slots());
        validateException(draft, day, slotReferences(Stream.empty(), draft.stream()));
        ScheduleException row = new ScheduleException();
        row.setBusinessDate(date.toString());
        row.setCreatedAt(now.toEpochMilli());
        row.setUpdatedAt(now.toEpochMilli());
        exceptions.insert(row);
        insertExceptionSlots(row, draft);
        return exceptionView(row, today);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO updateException(String id, UpdateScheduleExceptionDTO request) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        ScheduleException row = requireException(identifier(id));
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        checkExceptionDate(date, today);
        List<ScheduleExceptionSlot> draft = exceptionDraft(request.slots());
        validateException(draft, businessDays.day(date), slotReferences(Stream.empty(), draft.stream()));
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(exceptions.updateById(row));
        exceptionSlots.delete(Wrappers.<ScheduleExceptionSlot>query().eq("schedule_exception_id", row.getId()));
        insertExceptionSlots(row, draft);
        return exceptionView(row, today);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteException(String id) {
        ScheduleException row = requireException(identifier(id));
        checkExceptionDate(LocalDate.parse(row.getBusinessDate()), businessDays.today());
        requireUpdated(exceptions.deleteById(row.getId()));
    }

    private List<EffectiveScheduleDayVO> effectiveWindow(LocalDate from, LocalDate to) {
        List<EffectiveScheduleDayVO> days = effectiveDays(businessDays.days(from.minusDays(1), to.plusDays(1)));
        List<EffectiveScheduleDayVO> requested = new ArrayList<>();
        for (int i = 1; i < days.size() - 1; i++) {
            EffectiveScheduleDayVO day = days.get(i);
            EffectiveSlotVO prev = days.get(i - 1).slots().getLast();
            EffectiveSlotVO next = days.get(i + 1).slots().getFirst();
            List<EffectiveSlotVO> segs = new ArrayList<>(day.slots());
            int last = segs.size() - 1;
            EffectiveSlotVO firstSlot = segs.getFirst();
            EffectiveSlotVO lastSlot = segs.getLast();
            String fromTime = continuous(prev, firstSlot) ? prev.startLocal().substring(LOCAL_TIME_OFFSET) : null;
            String toTime = continuous(lastSlot, next) ? next.endLocal().substring(LOCAL_TIME_OFFSET) : null;
            if (last == 0) {
                segs.set(0, withContinuations(firstSlot, fromTime, toTime));
            } else {
                segs.set(0, withContinuations(firstSlot, fromTime, firstSlot.continuesUntil()));
                segs.set(last, withContinuations(lastSlot, lastSlot.continuedFrom(), toTime));
            }
            requested.add(new EffectiveScheduleDayVO(day.businessDate(), day.startAt(), day.endAt(), day.configured(),
                day.source(), day.exceptionId(), segs, day.budget()));
        }
        return requested;
    }

    private List<EffectiveScheduleDayVO> effectiveDays(List<Day> days) {
        List<ScheduleTemplateSlot> template = templateRows();
        Map<LocalDate, ScheduleException> overrides = exceptions.selectList(Wrappers.<ScheduleException>query()
            .between("business_date", days.getFirst().date().toString(), days.getLast().date().toString())).stream()
            .collect(Collectors.toMap(r -> LocalDate.parse(r.getBusinessDate()), r -> r));
        Map<Long, List<ScheduleExceptionSlot>> entries = slotsByException(overrides.values());
        LongFunction<ActivityTagRefVO> refs =
            slotReferences(template.stream(), entries.values().stream().flatMap(List::stream));
        return days.stream().map(day -> {
            ScheduleException override = overrides.get(day.date());
            EffectiveScheduleSource source = override != null ? EffectiveScheduleSource.EXCEPTION
                : template.isEmpty() ? EffectiveScheduleSource.UNCONFIGURED : EffectiveScheduleSource.BASE_TEMPLATE;
            List<EffectiveSlotVO> resolved = override != null
                ? resolveException(entries.getOrDefault(override.getId(), List.of()), day, refs).slots()
                : effectiveTemplate(template, day, source, refs);
            List<EffectiveSlotVO> effective = fillGaps(resolved, day);
            boolean configured = source != EffectiveScheduleSource.UNCONFIGURED;
            return new EffectiveScheduleDayVO(day.date(), day.start().atZone(day.zone()).toOffsetDateTime(),
                day.end().atZone(day.zone()).toOffsetDateTime(), configured, source,
                override == null ? null : override.getId().toString(), effective, budget(effective, configured));
        }).toList();
    }

    private Resolution resolveException(List<ScheduleExceptionSlot> slots, Day day,
        LongFunction<ActivityTagRefVO> tags) {
        ArrayList<ResolvedSlot> resolved = new ArrayList<>();
        ArrayList<BusinessDayExceptionIssueVO> issues = new ArrayList<>();
        for (ScheduleExceptionSlot s : slots) {
            try {
                Instant start = s.getStartLocal() == null ? day.start()
                    : businessDays.resolve(s.getStartLocal(), s.getStartOffsetMinutes(), day.zone());
                Instant end = s.getEndLocal() == null ? day.end()
                    : businessDays.resolve(s.getEndLocal(), s.getEndOffsetMinutes(), day.zone());
                if (!end.isAfter(start)) {
                    issues.add(new BusinessDayExceptionIssueVO(s.getEndLocal(),
                        BusinessDayExceptionIssueKind.ZERO_LENGTH, s.getStartLocal()));
                } else {
                    resolved.add(new ResolvedSlot(start, end, s));
                }
            } catch (BusinessException invalidOffset) {
                issues.add(new BusinessDayExceptionIssueVO(s.getEndLocal(),
                    BusinessDayExceptionIssueKind.INVALID_OFFSET, s.getStartLocal()));
            }
        }
        if (!issues.isEmpty()) {
            return new Resolution(List.of(), issues);
        }
        resolved.sort(Comparator.comparing(ResolvedSlot::start).thenComparing(ResolvedSlot::end));
        ArrayList<EffectiveSlotVO> output = new ArrayList<>();
        Instant cursor = day.start();
        for (ResolvedSlot e : resolved) {
            if (e.start().isBefore(day.start()) || e.end().isAfter(day.end())) {
                issues.add(new BusinessDayExceptionIssueVO(local(e.end(), day.zone()),
                    BusinessDayExceptionIssueKind.NOT_COVERED, local(e.start(), day.zone())));
            } else if (e.start().isBefore(cursor)) {
                issues.add(new BusinessDayExceptionIssueVO(local(cursor, day.zone()),
                    BusinessDayExceptionIssueKind.OVERLAP, local(e.start(), day.zone())));
            }
            if (e.end().isAfter(cursor)) {
                cursor = e.end();
            }
            ScheduleExceptionSlot s = e.slot();
            output.add(slotView(e.start(), e.end(), day.zone(), s.getStartLocal() == null, s.getEndLocal() == null,
                tags.apply(s.getActivityTagId()), s.getFixedOccupied(), EffectiveScheduleSource.EXCEPTION, null, null));
        }
        return new Resolution(output, issues);
    }

    private static List<EffectiveSlotVO> effectiveTemplate(List<ScheduleTemplateSlot> slots, Day day,
        EffectiveScheduleSource source, LongFunction<ActivityTagRefVO> tags) {
        ArrayList<EffectiveSlotVO> resolved = new ArrayList<>();
        ZoneId zone = day.zone();
        LocalDate first = day.start().atZone(zone).toLocalDate().minusDays(1);
        LocalDate last = day.end().atZone(zone).toLocalDate();
        for (LocalDate date = first; !date.isAfter(last); date = date.plusDays(1)) {
            for (ScheduleTemplateSlot s : slots) {
                LocalTime st = LocalTime.parse(s.getStartTime());
                LocalTime et = LocalTime.parse(s.getEndTime());
                LocalDate endDate = et.isAfter(st) ? date : date.plusDays(1);
                Instant origStart = templateEndpoint(date.atTime(st), zone);
                Instant origEnd = templateEndpoint(endDate.atTime(et), zone);
                boolean continued = origStart.isBefore(day.start());
                boolean continues = origEnd.isAfter(day.end());
                Instant start = continued ? day.start() : origStart;
                Instant end = continues ? day.end() : origEnd;
                if (end.isAfter(start)) {
                    resolved.add(slotView(start, end, zone, false, false, tags.apply(s.getActivityTagId()),
                        s.getFixedOccupied(), source, continued ? s.getStartTime() : null,
                        continues ? s.getEndTime() : null));
                }
            }
        }
        return resolved.stream().sorted(Comparator.comparing(s -> s.timeRange().startAt().toInstant())).toList();
    }

    private static List<EffectiveSlotVO> fillGaps(List<EffectiveSlotVO> resolved, Day day) {
        ArrayList<EffectiveSlotVO> output = new ArrayList<>();
        Instant cursor = day.start();
        for (EffectiveSlotVO s : resolved) {
            Instant origStart = s.timeRange().startAt().toInstant();
            Instant origEnd = s.timeRange().endAt().toInstant();
            Instant start = origStart.isBefore(cursor) ? cursor : origStart;
            Instant end = origEnd.isAfter(day.end()) ? day.end() : origEnd;
            if (!end.isAfter(start)) {
                continue;
            }
            if (start.isAfter(cursor)) {
                output.add(slotView(cursor, start, day.zone(), false, false, null, false,
                    EffectiveScheduleSource.UNSCHEDULED, null, null));
            }
            boolean left = start.equals(origStart);
            boolean right = end.equals(origEnd);
            output.add(slotView(start, end, day.zone(), left && s.anchoredStart(), right && s.anchoredEnd(),
                s.activityTag(), s.fixedOccupied(), s.source(), left ? s.continuedFrom() : null,
                right ? s.continuesUntil() : null));
            cursor = end;
        }
        if (day.end().isAfter(cursor)) {
            output.add(slotView(cursor, day.end(), day.zone(), false, false, null, false,
                EffectiveScheduleSource.UNSCHEDULED, null, null));
        }
        return output;
    }

    private static List<CoverageIssueVO> templateOverlaps(List<ScheduleTemplateSlot> slots) {
        int[] occupancy = new int[MINUTES_PER_DAY];
        for (ScheduleTemplateSlot s : slots) {
            int start = LocalTime.parse(s.getStartTime()).toSecondOfDay() / SECONDS_PER_MINUTE;
            int end = LocalTime.parse(s.getEndTime()).toSecondOfDay() / SECONDS_PER_MINUTE;
            int elapsed = Math.floorMod(end - start, MINUTES_PER_DAY);
            int duration = elapsed == 0 ? MINUTES_PER_DAY : elapsed;
            for (int m = 0; m < duration; m++) {
                occupancy[(start + m) % MINUTES_PER_DAY]++;
            }
        }
        List<CoverageIssueVO> issues = new ArrayList<>();
        for (int m = 0; m < MINUTES_PER_DAY;) {
            int start = m++;
            if (occupancy[start] <= 1) {
                continue;
            }
            while (m < MINUTES_PER_DAY && occupancy[m] > 1) {
                m++;
            }
            issues.add(new CoverageIssueVO(CoverageIssueKind.OVERLAP,
                LocalTime.ofSecondOfDay((long)(start % MINUTES_PER_DAY) * SECONDS_PER_MINUTE).toString(),
                LocalTime.ofSecondOfDay((long)(m % MINUTES_PER_DAY) * SECONDS_PER_MINUTE).toString(), null));
        }
        return issues;
    }

    private Map<Long, List<ScheduleExceptionSlot>> slotsByException(Collection<ScheduleException> overrides) {
        if (overrides.isEmpty()) {
            return Map.of();
        }
        return exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .in("schedule_exception_id", overrides.stream().map(ScheduleException::getId).toList()))
            .stream().collect(Collectors.groupingBy(ScheduleExceptionSlot::getScheduleExceptionId));
    }

    private void insertExceptionSlots(ScheduleException row, List<ScheduleExceptionSlot> entries) {
        for (ScheduleExceptionSlot entry : entries) {
            entry.setScheduleExceptionId(row.getId());
            exceptionSlots.insert(entry);
        }
    }

    private List<ScheduleExceptionSlot> exceptionDraft(List<ExceptionSlotDTO> request) {
        Set<Long> active = activeTags(request.stream().map(ExceptionSlotDTO::activityTagId).toList());
        ArrayList<ScheduleExceptionSlot> result = new ArrayList<>();
        for (int i = 0; i < request.size(); i++) {
            ExceptionSlotDTO dto = request.get(i);
            LocalDateTimeDTO start = dto.start().orElse(null);
            LocalDateTimeDTO end = dto.end().orElse(null);
            if (dto.start().isUndefined() || dto.end().isUndefined()) {
                throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "必须显式提供时段起止或锚定");
            }
            boolean startAnchorInsideDay = start == null && i != 0;
            boolean endAnchorInsideDay = end == null && i != request.size() - 1;
            if (startAnchorInsideDay || endAnchorInsideDay) {
                throw coverageFailure(List.of());
            }
            ScheduleExceptionSlot row = new ScheduleExceptionSlot();
            row.setStartLocal(start == null ? null : start.local());
            row.setStartOffsetMinutes(start == null ? null : start.offsetMinutes().orElse(null));
            row.setEndLocal(end == null ? null : end.local());
            row.setEndOffsetMinutes(end == null ? null : end.offsetMinutes().orElse(null));
            row.setActivityTagId(activeTag(dto.activityTagId(), active));
            row.setFixedOccupied(dto.fixedOccupied());
            result.add(row);
        }
        return result;
    }

    private void validateException(List<ScheduleExceptionSlot> entries, Day day, LongFunction<ActivityTagRefVO> refs) {
        Resolution checked = resolveException(entries, day, refs);
        if (checked.issues().stream().anyMatch(i -> i.kind() == BusinessDayExceptionIssueKind.INVALID_OFFSET)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, INVALID_LOCAL_TIME, "作息例外含无效的本地时刻或偏移");
        }
        if (!checked.issues().isEmpty()) {
            List<CoverageIssueVO> diagnostics = checked.issues().stream().map(i -> new CoverageIssueVO(
                switch (i.kind()) {
                    case OVERLAP -> CoverageIssueKind.OVERLAP;
                    case ZERO_LENGTH -> CoverageIssueKind.ZERO_LENGTH;
                    default -> CoverageIssueKind.OUTSIDE_DAY;
                },
                Objects.toString(i.start(), day.start().atZone(day.zone()).toLocalDateTime().toString()),
                Objects.toString(i.end(), day.end().atZone(day.zone()).toLocalDateTime().toString()),
                day.date())).toList();
            throw coverageFailure(diagnostics);
        }
    }

    private ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        Day day = businessDays.day(date);
        List<ScheduleTemplateSlot> template = templateRows();
        List<ScheduleExceptionSlot> overrides = exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .eq("schedule_exception_id", row.getId()).orderByAsc("id"));
        LongFunction<ActivityTagRefVO> refs = slotReferences(template.stream(), overrides.stream());
        List<EffectiveSlotVO> entries = resolveException(overrides, day, refs).slots();
        List<EffectiveSlotVO> baseline = effectiveTemplate(template, day, EffectiveScheduleSource.BASE_TEMPLATE, refs);
        List<String> summary = entries.stream()
            .filter(e -> baseline.stream().noneMatch(s -> s.timeRange().equals(e.timeRange())
                && s.activityTag().equals(e.activityTag())
                && ObjectUtil.equal(s.fixedOccupied(), e.fixedOccupied())))
            .map(e -> e.startLocal().substring(LOCAL_TIME_OFFSET) + "–" + e.endLocal().substring(LOCAL_TIME_OFFSET)
                + " " + e.activityTag().name())
            .toList();
        return new ScheduleExceptionVO(row.getId().toString(), date, entries, summary, !date.isBefore(today));
    }

    private List<ScheduleTemplateSlot> templateRows() {
        return templateSlots.selectList(Wrappers.<ScheduleTemplateSlot>query().orderByAsc("start_time"));
    }

    private ActivityTag requireTag(String id) {
        ActivityTag row = tags.selectById(identifier(id));
        if (row == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "活动标签不存在");
        }
        return row;
    }

    private ScheduleException requireException(long id) {
        ScheduleException row = exceptions.selectById(id);
        if (row == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "作息例外不存在");
        }
        return row;
    }

    private Set<Long> activeTags(List<String> requested) {
        return requested.isEmpty() ? Set.of() : tags.selectList(Wrappers.<ActivityTag>query()
            .select("id").in("id", requested).isNull("disabled_at")).stream()
            .map(ActivityTag::getId).collect(Collectors.toSet());
    }

    private void uniqueName(String name, Long other) {
        if (tags.exists(Wrappers.<ActivityTag>query().eq(TAG_NAME_COLUMN, name)
            .isNull("disabled_at").ne(other != null, "id", other))) {
            throw new BusinessException(CONFLICT, ACTIVITY_TAG_NAME_TAKEN, "已有同名启用活动标签");
        }
    }

    private LongFunction<ActivityTagRefVO> slotReferences(Stream<ScheduleTemplateSlot> template,
        Stream<ScheduleExceptionSlot> ex) {
        Set<Long> ids = Stream.concat(template.map(ScheduleTemplateSlot::getActivityTagId),
            ex.map(ScheduleExceptionSlot::getActivityTagId)).collect(Collectors.toSet());
        return tagReferences(ids)::get;
    }

    private static ScheduleTemplateVO templateView(List<ScheduleTemplateSlot> rows,
        LongFunction<ActivityTagRefVO> refs) {
        return new ScheduleTemplateVO(rows.stream().map(r -> {
            ActivityTagRefVO tag = refs.apply(r.getActivityTagId());
            return new ScheduleTemplateSlotVO(r.getStartTime(), r.getEndTime(),
                r.getEndTime().compareTo(r.getStartTime()) <= 0, tag, r.getFixedOccupied(),
                allocatable(tag, r.getFixedOccupied()));
        }).toList());
    }

    private static boolean continuous(EffectiveSlotVO prev, EffectiveSlotVO next) {
        boolean linked = prev.continuesUntil() != null && next.continuedFrom() != null
            && prev.timeRange().endAt().isEqual(next.timeRange().startAt());
        return linked && Objects.equals(prev.activityTag(), next.activityTag())
            && Objects.equals(prev.fixedOccupied(), next.fixedOccupied());
    }

    private static EffectiveSlotVO withContinuations(EffectiveSlotVO s, String from, String to) {
        return new EffectiveSlotVO(s.timeRange(), s.startLocal(), s.endLocal(), s.anchoredStart(), s.anchoredEnd(),
            s.activityTag(), s.fixedOccupied(), s.allocatable(), s.source(), from, to);
    }

    private static EffectiveSlotVO slotView(Instant start, Instant end, ZoneId zone, boolean anchoredStart,
        boolean anchoredEnd, ActivityTagRefVO tag, boolean fixed, EffectiveScheduleSource source,
        String continuedFrom, String continuesUntil) {
        TimeRange time = new TimeRange(start.atZone(zone).toOffsetDateTime(), end.atZone(zone).toOffsetDateTime());
        return new EffectiveSlotVO(time, local(start, zone), local(end, zone), anchoredStart, anchoredEnd, tag,
            fixed, allocatable(tag, fixed), source, continuedFrom, continuesUntil);
    }

    private static boolean allocatable(ActivityTagRefVO tag, boolean fixed) {
        return tag != null && tag.category() == ActivityTagCategory.TASK && !fixed;
    }

    private static Instant templateEndpoint(LocalDateTime time, ZoneId zone) {
        ZoneOffsetTransition transition = zone.getRules().getTransition(time);
        return transition != null && transition.isGap() ? transition.getInstant() : time.atZone(zone).toInstant();
    }

    private static String local(Instant instant, ZoneId zone) {
        return LOCAL_FMT.format(instant.atZone(zone));
    }

    private static ActivityTagVO tagView(ActivityTag row) {
        ArrayList<ActivityTagAction> actions = new ArrayList<>();
        boolean editableLifeTag = ActivityTagCategory.LIFE.name().equals(row.getCategory())
            && !SLEEP_CODE.equals(row.getBuiltinCode());
        if (row.getBuiltinCode() == null || editableLifeTag) {
            actions.add(ActivityTagAction.UPDATE);
        }
        actions.add(row.getDisabledAt() == null ? ActivityTagAction.DISABLE : ActivityTagAction.ENABLE);
        return new ActivityTagVO(row.getId().toString(), row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()), row.getBuiltinCode(),
            row.getColorKey() == null ? null : ColorKey.fromValue(row.getColorKey()),
            row.getIncludeInPlan() && !SLEEP_CODE.equals(row.getBuiltinCode()),
            row.getDisabledAt() == null ? null : Instant.ofEpochMilli(row.getDisabledAt()).atOffset(ZoneOffset.UTC),
            actions);
    }

    private static ActivityTagRefVO reference(ActivityTag row) {
        return new ActivityTagRefVO(row.getId().toString(), row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()), row.getBuiltinCode(), row.getColorKey());
    }

    private static BudgetVO budget(List<EffectiveSlotVO> slots, boolean configured) {
        LinkedHashMap<ActivityTagRefVO, Long> byTag = new LinkedHashMap<>();
        long occupied = 0;
        long total = 0;
        for (EffectiveSlotVO s : slots) {
            long millis = Duration.between(s.timeRange().startAt(), s.timeRange().endAt()).toMillis();
            if (s.fixedOccupied()) {
                occupied += millis;
            }
            if (s.allocatable()) {
                total += millis;
                byTag.merge(s.activityTag(), millis, Long::sum);
            }
        }
        return new BudgetVO(configured ? Math.toIntExact(Duration.ofMillis(total).toMinutes()) : null,
            byTag.entrySet().stream()
                .map(e -> new TagMinutesVO(e.getKey(), Math.toIntExact(Duration.ofMillis(e.getValue()).toMinutes())))
                .toList(),
            Math.toIntExact(Duration.ofMillis(occupied).toMinutes()));
    }

    private static long activeTag(String raw, Set<Long> active) {
        long id = identifier(raw);
        if (!active.contains(id)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用");
        }
        return id;
    }

    private static long identifier(String id) {
        try {
            return Long.parseLong(id);
        } catch (NumberFormatException invalid) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "对象标识无效");
        }
    }

    private static String validName(String name) {
        if (name == null || name.isBlank()) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "活动标签名称不能为空");
        }
        return name.strip();
    }

    private static void requireLife(ActivityTagCategory category, Boolean include) {
        if (category != ActivityTagCategory.LIFE && include != null) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, FIELD_NOT_APPLICABLE, "只有生活类标签可纳入计划与记录");
        }
    }

    private static void requireUpdated(int affected) {
        if (affected != 1) {
            throw new IllegalStateException("作息写事务未更新已锁定的记录");
        }
    }

    private static BusinessException coverageFailure(List<CoverageIssueVO> issues) {
        return new BusinessException(UNPROCESSABLE_CONTENT, SCHEDULE_COVERAGE_INVALID, "作息时段无效或相互重叠",
            problem -> problem.setCoverageIssues(issues));
    }

    private static void checkExceptionDate(LocalDate date, LocalDate today) {
        if (date.isBefore(today)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "已过业务日期的例外不可修改");
        }
    }

    private record Resolution(List<EffectiveSlotVO> slots, List<BusinessDayExceptionIssueVO> issues) {
    }

    private record ResolvedSlot(Instant start, Instant end, ScheduleExceptionSlot slot) {
    }
}
