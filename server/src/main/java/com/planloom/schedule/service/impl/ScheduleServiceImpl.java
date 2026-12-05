package com.planloom.schedule.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.patch.FieldEdits;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemActivityTagReferences;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ExceptionSlotDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.dto.ScheduleTemplateSlotDTO;
import com.planloom.schedule.model.dto.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.enums.ActivityTagAction;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.BudgetVO;
import com.planloom.schedule.model.vo.CoverageIssueVO;
import com.planloom.schedule.model.vo.DayBoundaryVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.TagMinutesVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVO;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.schedule.mapper.ActivityTagMapper;
import com.planloom.schedule.mapper.ScheduleExceptionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionSlotMapper;
import com.planloom.schedule.mapper.ScheduleTemplateSlotMapper;
import com.planloom.schedule.model.entity.ActivityTag;
import com.planloom.schedule.model.entity.ScheduleException;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.ScheduleTemplateSlot;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import com.planloom.settings.service.BusinessDayService.Day;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.settings.service.GlobalSettingService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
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
public class ScheduleServiceImpl implements ScheduleService {
    private static final int MAX_EFFECTIVE_DATE_SPAN = 30;
    private static final String SLEEP_CODE = "SLEEP";
    private static final String TAG_NAME_COLUMN = "name";

    private final Clock clock;
    private final BusinessDayService businessDays;
    private final ActivityTagMapper tags;
    private final ScheduleTemplateSlotMapper templateSlots;
    private final ScheduleExceptionMapper exceptions;
    private final ScheduleExceptionSlotMapper exceptionSlots;
    private final GlobalSettingService preferences;
    private final RepetitionSettingService repetition;
    private final ScheduleSlots slots;

    @Override
    public EffectiveScheduleDayVO effectiveDay(LocalDate date) {
        return effectiveWindow(date, date).getFirst();
    }

    @Override
    public ScheduleExceptionVO dayException(LocalDate date, Instant now) {
        ScheduleException row = exceptionAt(date);
        return row == null ? null : exceptionView(row, businessDays.currentDate(now));
    }

    @Override
    public ScheduleSettingsVO focusSettings() {
        return settingsView(preferences.read());
    }

    private List<EffectiveScheduleDayVO> effectiveWindow(LocalDate from, LocalDate to) {
        List<EffectiveScheduleDayVO> days = effectiveDays(businessDays.days(from.minusDays(1), to.plusDays(1)));
        List<EffectiveScheduleDayVO> requested = new ArrayList<>();
        for (int i = 1; i < days.size() - 1; i++) {
            EffectiveScheduleDayVO day = days.get(i);
            EffectiveSlotVO previous = days.get(i - 1).slots().getLast();
            EffectiveSlotVO following = days.get(i + 1).slots().getFirst();
            List<EffectiveSlotVO> segments = new ArrayList<>(day.slots());
            int last = segments.size() - 1;
            EffectiveSlotVO firstSlot = segments.getFirst();
            EffectiveSlotVO lastSlot = segments.getLast();
            String fromTime = continuous(previous, firstSlot) ? previous.startLocal().substring(11) : null;
            String toTime = continuous(lastSlot, following) ? following.endLocal().substring(11) : null;
            if (last == 0) {
                segments.set(0, continuations(firstSlot, fromTime, toTime));
            } else {
                segments.set(0, continuations(firstSlot, fromTime, firstSlot.continuesUntil()));
                segments.set(last, continuations(lastSlot, lastSlot.continuedFrom(), toTime));
            }
            requested.add(new EffectiveScheduleDayVO(day.businessDate(), day.startAt(), day.endAt(), day.configured(),
                day.source(), day.exceptionId(), segments, day.budget()));
        }
        return requested;
    }

    private static boolean continuous(EffectiveSlotVO previous, EffectiveSlotVO following) {
        return previous.continuesUntil() != null && following.continuedFrom() != null
            && previous.timeRange().endAt().isEqual(following.timeRange().startAt())
            && Objects.equals(previous.activityTag(), following.activityTag())
            && Objects.equals(previous.fixedOccupied(), following.fixedOccupied());
    }

    private static EffectiveSlotVO continuations(EffectiveSlotVO slot, String from, String to) {
        return new EffectiveSlotVO(slot.timeRange(), slot.startLocal(), slot.endLocal(), slot.anchoredStart(),
            slot.anchoredEnd(), slot.activityTag(), slot.fixedOccupied(), slot.allocatable(),
            slot.source(), from, to);
    }

    private List<EffectiveScheduleDayVO> effectiveDays(List<Day> days) {
        List<ScheduleTemplateSlot> template = templateRows();
        Map<LocalDate, ScheduleException> overrides = exceptions.selectList(Wrappers.<ScheduleException>query()
            .between("business_date", days.getFirst().date().toString(), days.getLast().date().toString())).stream()
            .collect(Collectors.toMap(row -> LocalDate.parse(row.getBusinessDate()), row -> row));
        Map<Long, List<ScheduleExceptionSlot>> entries = slotsByException(overrides.values());
        LongFunction<ActivityTagRefVO> refs =
            slotReferences(template.stream(), entries.values().stream().flatMap(List::stream));
        return days.stream().map(day -> {
            ScheduleException override = overrides.get(day.date());
            return resolveDay(day, template, override,
                override == null ? List.of() : entries.getOrDefault(override.getId(), List.of()), refs);
        }).toList();
    }

    private Map<Long, List<ScheduleExceptionSlot>> slotsByException(Collection<ScheduleException> overrides) {
        if (overrides.isEmpty()) {
            return Map.of();
        }
        return exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .in("schedule_exception_id", overrides.stream().map(ScheduleException::getId).toList()))
            .stream().collect(Collectors.groupingBy(ScheduleExceptionSlot::getScheduleExceptionId));
    }

    @Override
    public List<LocalDate> invalidExceptionDates(LocalDate from, Function<LocalDate, Day> resolveDay) {
        List<ScheduleException> affected = exceptions.selectList(Wrappers.<ScheduleException>query()
            .ge("business_date", from.toString()).orderByAsc("business_date"));
        Map<Long, List<ScheduleExceptionSlot>> entries = slotsByException(affected);
        List<LocalDate> invalid = new ArrayList<>();
        for (ScheduleException row : affected) {
            LocalDate date = LocalDate.parse(row.getBusinessDate());
            List<ScheduleExceptionSlot> slotsForDate = entries.getOrDefault(row.getId(), List.of());
            if (!slots.resolveException(slotsForDate, resolveDay.apply(date), ignored -> null).issues().isEmpty()) {
                invalid.add(date);
            }
        }
        return invalid;
    }

    private EffectiveScheduleDayVO resolveDay(Day day, List<ScheduleTemplateSlot> template,
        ScheduleException override, List<ScheduleExceptionSlot> entries, LongFunction<ActivityTagRefVO> refs) {
        EffectiveScheduleSource source = template.isEmpty()
            ? EffectiveScheduleSource.UNCONFIGURED : EffectiveScheduleSource.BASE_TEMPLATE;
        List<EffectiveSlotVO> resolved;
        if (override == null) {
            resolved = slots.effectiveTemplate(template, day, source, refs);
        } else {
            source = EffectiveScheduleSource.EXCEPTION;
            resolved = slots.resolveException(entries, day, refs).slots();
        }
        List<EffectiveSlotVO> effective = slots.fillGaps(resolved, day);
        boolean configured = source != EffectiveScheduleSource.UNCONFIGURED;
        return new EffectiveScheduleDayVO(day.date(), day.start().atZone(day.zone()).toOffsetDateTime(),
            day.end().atZone(day.zone()).toOffsetDateTime(), configured, source,
            override == null ? null : override.getId().toString(), effective, budget(effective, configured));
    }

    @Override
    public EffectiveScheduleVO effective(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(MAX_EFFECTIVE_DATE_SPAN))) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "只可读取连续 31 个业务日期");
        }
        ScheduleSettingsVO settings = focusSettings();
        return new EffectiveScheduleVO(effectiveWindow(from, to), settings.focusMinutes(),
            settings.restMinutes(), settings.researchAdviceEnabled());
    }

    @Override
    public ActivityTagVO tag(String id) {
        return tagView(requireTag(id));
    }

    @Override
    public Map<Long, ActivityTagVO> tags(Set<Long> ids) {
        return ids.isEmpty() ? Map.of() : tags.selectByIds(ids).stream()
            .collect(Collectors.toMap(ActivityTag::getId, ScheduleServiceImpl::tagView));
    }

    @Override
    public Map<Long, ActivityTagRefVO> tagReferences(Set<Long> ids) {
        return ids.isEmpty() ? Map.of() : tags.selectByIds(ids).stream()
            .collect(Collectors.toMap(ActivityTag::getId, ScheduleServiceImpl::reference));
    }

    @Override
    public ActivityTagRefVO tagRef(String id) {
        return reference(requireTag(id));
    }

    @Override
    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled) {
        List<ActivityTag> records = tags.selectList(Wrappers.<ActivityTag>query()
            .eq(category != null, "category", category == null ? null : category.name())
            .isNull(!includeDisabled, "disabled_at").orderByDesc("builtin_code IS NOT NULL").orderByAsc("id"));
        return new ActivityTagListVO(records.stream().map(ScheduleServiceImpl::tagView).toList(), records.size());
    }

    @Override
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

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO updateTag(String id, UpdateActivityTagDTO request) {
        ActivityTag row = requireTag(id);
        String name = request.name() == null ? null : validName(request.name());
        ColorKey colorKey = request.colorKey();
        String color = colorKey == null ? null : colorKey.wireValue();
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
        Instant now = clock.instant();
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
            row.setUpdatedAt(now.toEpochMilli());
            requireUpdated(tags.updateById(row));
        }
        return tagView(row);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO setTagEnabled(String id, boolean enabled) {
        ActivityTag row = requireTag(id);
        Instant now = clock.instant();
        Long next = enabled ? null : now.toEpochMilli();
        if (enabled == (row.getDisabledAt() == null)) {
            throw new BusinessException(CONFLICT, INVALID_STATUS_TRANSITION, "活动标签已处于该状态");
        }
        if (enabled) {
            uniqueName(row.getName(), row.getId());
        } else {
            checkTagReferences(row.getId(), now);
        }
        row.setDisabledAt(next);
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(tags.updateById(row));
        return tagView(row);
    }

    private void checkTagReferences(long id, Instant now) {
        int templateCount = Math.toIntExact(templateSlots.selectCount(Wrappers.<ScheduleTemplateSlot>query()
            .eq("activity_tag_id", id)));
        LocalDate today = businessDays.currentDate(now);
        List<LocalDate> dates = exceptions.referencedDates(id, today.toString()).stream()
            .map(LocalDate::parse).toList();
        if (templateCount > 0 || !dates.isEmpty()) {
            throw new BusinessException(CONFLICT, ACTIVITY_TAG_IN_USE, "活动标签仍被作息引用",
                problem -> problem.setActivityTagReferences(new ProblemActivityTagReferences(templateCount, dates)));
        }
    }

    @Override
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

    private static void requireUpdated(int affected) {
        if (affected != 1) {
            throw new IllegalStateException("作息写事务未更新已锁定的记录");
        }
    }

    private static OffsetDateTime offset(Long epoch) {
        return epoch == null ? null : Instant.ofEpochMilli(epoch).atOffset(ZoneOffset.UTC);
    }

    private static ScheduleSettingsVO settingsView(GlobalSetting settings) {
        return new ScheduleSettingsVO(settings.getFocusMinutes(), settings.getRestMinutes(),
            settings.getResearchAdviceEnabled());
    }

    private ActivityTag requireTag(String id) {
        ActivityTag row = tags.selectById(identifier(id));
        if (row == null) {
            throw notFound("活动标签不存在");
        }
        return row;
    }

    private Set<Long> activeTags(List<String> requested) {
        return requested.isEmpty() ? Set.of() : tags.selectList(Wrappers.<ActivityTag>query()
            .select("id").in("id", requested).isNull("disabled_at")).stream()
            .map(ActivityTag::getId).collect(Collectors.toSet());
    }

    private static long activeTag(String raw, Set<Long> active) {
        long id = identifier(raw);
        if (!active.contains(id)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, ACTIVITY_TAG_UNAVAILABLE, "活动标签不可用");
        }
        return id;
    }

    private void uniqueName(String name, Long other) {
        if (tags.exists(Wrappers.<ActivityTag>query().eq(TAG_NAME_COLUMN, name)
            .isNull("disabled_at").ne(other != null, "id", other))) {
            throw new BusinessException(CONFLICT, ACTIVITY_TAG_NAME_TAKEN, "已有同名启用活动标签");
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

    private static ActivityTagVO tagView(ActivityTag row) {
        ArrayList<ActivityTagAction> actions = new ArrayList<>();
        boolean editableLifeTag = ActivityTagCategory.LIFE.name().equals(row.getCategory())
            && !SLEEP_CODE.equals(row.getBuiltinCode());
        if (row.getBuiltinCode() == null || editableLifeTag) {
            actions.add(ActivityTagAction.UPDATE);
        }
        actions.add(row.getDisabledAt() == null ? ActivityTagAction.DISABLE : ActivityTagAction.ENABLE);
        return new ActivityTagVO(
            row.getId().toString(),
            row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()),
            row.getBuiltinCode(),
            row.getColorKey() == null ? null : ColorKey.fromValue(row.getColorKey()),
            row.getIncludeInPlan() && !SLEEP_CODE.equals(row.getBuiltinCode()),
            offset(row.getDisabledAt()),
            actions);
    }

    private static ActivityTagRefVO reference(ActivityTag row) {
        return new ActivityTagRefVO(row.getId().toString(), row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()), row.getBuiltinCode(), row.getColorKey());
    }

    private LongFunction<ActivityTagRefVO> slotReferences(Stream<ScheduleTemplateSlot> template,
        Stream<ScheduleExceptionSlot> exceptions) {
        Set<Long> ids = Stream.concat(template.map(ScheduleTemplateSlot::getActivityTagId),
            exceptions.map(ScheduleExceptionSlot::getActivityTagId)).collect(Collectors.toSet());
        return tagReferences(ids)::get;
    }

    private static BudgetVO budget(List<EffectiveSlotVO> slots, boolean configured) {
        LinkedHashMap<ActivityTagRefVO, Long> byTag = new LinkedHashMap<>();
        long occupied = 0;
        long total = 0;
        for (EffectiveSlotVO slot : slots) {
            TimeRange range = slot.timeRange();
            long millis = Duration.between(range.startAt(), range.endAt()).toMillis();
            if (slot.fixedOccupied()) {
                occupied += millis;
            }
            if (slot.allocatable()) {
                total += millis;
                byTag.merge(slot.activityTag(), millis, Long::sum);
            }
        }
        return new BudgetVO(configured ? minutes(total) : null, byTag.entrySet().stream()
            .map(entry -> new TagMinutesVO(entry.getKey(), minutes(entry.getValue()))).toList(), minutes(occupied));
    }

    private static int minutes(long millis) {
        return Math.toIntExact(Duration.ofMillis(millis).toMinutes());
    }

    private static long identifier(String id) {
        try {
            return Long.parseLong(id);
        } catch (NumberFormatException invalid) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "对象标识无效");
        }
    }

    private static BusinessException notFound(String message) {
        return new BusinessException(org.springframework.http.HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, message);
    }

    @Override
    public SchedulePageVO page() {
        List<ScheduleTemplateSlot> template = templateRows();
        Day day = businessDays.day(businessDays.today());
        List<ActivityTag> allTags = tags.selectList(Wrappers.<ActivityTag>query()
            .orderByDesc("builtin_code IS NOT NULL").orderByAsc("id"));
        Map<Long, ActivityTagRefVO> refs =
            allTags.stream().collect(Collectors.toMap(ActivityTag::getId, ScheduleServiceImpl::reference));
        return new SchedulePageVO(!template.isEmpty(), new DayBoundaryVO(day.boundary(), day.zone().getId()),
            template.isEmpty() ? null : templateView(template, refs::get),
            allTags.stream().map(ScheduleServiceImpl::tagView).toList(), focusSettings(), repetition.defaults());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleTemplateVO saveTemplate(SaveScheduleTemplateDTO request) {
        Set<Long> active =
            activeTags(request.baseSlots().stream().map(ScheduleTemplateSlotDTO::activityTagId).toList());
        List<ScheduleTemplateSlot> draft = draftSlots(request.baseSlots(), active);
        templateSlots.delete(Wrappers.<ScheduleTemplateSlot>query());
        draft.forEach(templateSlots::insert);
        return templateView(templateRows(), slotReferences(draft.stream(), Stream.empty()));
    }

    private List<ScheduleTemplateSlot> templateRows() {
        return templateSlots.selectList(Wrappers.<ScheduleTemplateSlot>query().orderByAsc("start_time"));
    }

    private static ScheduleTemplateVO templateView(List<ScheduleTemplateSlot> rows,
        LongFunction<ActivityTagRefVO> refs) {
        return new ScheduleTemplateVO(rows.stream()
            .map(row -> ScheduleSlots.templateSlot(row, refs.apply(row.getActivityTagId()))).toList());
    }

    private List<ScheduleTemplateSlot> draftSlots(List<ScheduleTemplateSlotDTO> requested,
        Set<Long> active) {
        List<ScheduleTemplateSlot> draft = new ArrayList<>(requested.size());
        for (ScheduleTemplateSlotDTO dto : requested) {
            ScheduleTemplateSlot row = new ScheduleTemplateSlot();
            row.setStartTime(dto.startTime());
            row.setEndTime(dto.endTime());
            row.setActivityTagId(activeTag(dto.activityTagId(), active));
            row.setFixedOccupied(dto.fixedOccupied());
            draft.add(row);
        }
        List<CoverageIssueVO> issues = slots.overlaps(draft);
        if (!issues.isEmpty()) {
            throw coverageFailure(issues);
        }
        return draft;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO createException(CreateScheduleExceptionDTO request) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        LocalDate date = request.businessDate();
        checkExceptionDate(date, today);
        ScheduleException existing = exceptionAt(date);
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

    @Override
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

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteException(String id) {
        ScheduleException row = requireException(identifier(id));
        checkExceptionDate(LocalDate.parse(row.getBusinessDate()), businessDays.today());
        requireUpdated(exceptions.deleteById(row.getId()));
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

    private void validateException(List<ScheduleExceptionSlot> entries, Day day,
        LongFunction<ActivityTagRefVO> refs) {
        ScheduleSlots.Resolution checked = slots.resolveException(entries, day, refs);
        if (checked.issues().stream().anyMatch(issue -> issue.kind() == BusinessDayExceptionIssueKind.INVALID_OFFSET)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, INVALID_LOCAL_TIME, "作息例外含无效的本地时刻或偏移");
        }
        if (!checked.issues().isEmpty()) {
            List<CoverageIssueVO> diagnostics = checked.issues().stream().map(issue -> new CoverageIssueVO(
                switch (issue.kind()) {
                    case OVERLAP -> CoverageIssueKind.OVERLAP;
                    case ZERO_LENGTH -> CoverageIssueKind.ZERO_LENGTH;
                    default -> CoverageIssueKind.OUTSIDE_DAY;
                },
                Objects.toString(issue.start(), day.start().atZone(day.zone()).toLocalDateTime().toString()),
                Objects.toString(issue.end(), day.end().atZone(day.zone()).toLocalDateTime().toString()),
                day.date())).toList();
            throw coverageFailure(diagnostics);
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

    private ScheduleException exceptionAt(LocalDate date) {
        return exceptions.selectOne(Wrappers.<ScheduleException>query()
            .eq("business_date", date.toString()));
    }

    private ScheduleException requireException(long id) {
        ScheduleException row = exceptions.selectById(id);
        if (row == null) {
            throw notFound("作息例外不存在");
        }
        return row;
    }

    private List<ScheduleExceptionSlot> storedExceptionSlots(ScheduleException row) {
        return exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .eq("schedule_exception_id", row.getId()).orderByAsc("id"));
    }

    private ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        Day day = businessDays.day(date);
        List<ScheduleTemplateSlot> template = templateRows();
        List<ScheduleExceptionSlot> overrides = storedExceptionSlots(row);
        LongFunction<ActivityTagRefVO> refs = slotReferences(template.stream(), overrides.stream());
        return exceptionView(row, today, slots.resolveException(overrides, day, refs).slots(),
            slots.effectiveTemplate(template, day, EffectiveScheduleSource.BASE_TEMPLATE, refs));
    }

    private static ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today,
        List<EffectiveSlotVO> entries, List<EffectiveSlotVO> baseline) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        List<String> summary =
            entries.stream()
                .filter(entry -> baseline.stream()
                    .noneMatch(slot -> slot.timeRange().equals(entry.timeRange())
                        && slot.activityTag().equals(entry.activityTag())
                        && ObjectUtil.equal(slot.fixedOccupied(), entry.fixedOccupied())))
                .map(entry -> entry.startLocal().substring(11) + "–" + entry.endLocal().substring(11)
                    + " " + entry.activityTag().name())
                .toList();
        return new ScheduleExceptionVO(
            row.getId().toString(),
            date,
            entries,
            summary,
            !date.isBefore(today));
    }

}
