package com.planloom.schedule.service.impl;

import cn.hutool.core.util.ObjectUtil;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemActivityTagReferences;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.SlotValue;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.common.model.dto.LocalDateTimeDTO;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.common.model.enums.TimeRange;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.ExceptionSlotDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.dto.ScheduleTemplateSlotDTO;
import com.planloom.schedule.model.dto.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.WeekdayOverrideDTO;
import com.planloom.schedule.model.enums.TodayRemaining;
import com.planloom.schedule.model.enums.ActivityTagAction;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import com.planloom.schedule.model.enums.ScheduleAction;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.BudgetVO;
import com.planloom.schedule.model.vo.CoverageIssueVO;
import com.planloom.schedule.model.vo.DayBoundaryVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.model.vo.ScheduleExceptionSummaryVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.ScheduleExceptionsVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.TagMinutesVO;
import com.planloom.schedule.model.vo.ScheduleTemplateSlotVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVersionPageVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVersionVO;
import com.planloom.schedule.model.vo.WeekdayOverrideVO;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.schedule.mapper.ActivityTagMapper;
import com.planloom.schedule.mapper.ScheduleExceptionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionRevisionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionSlotMapper;
import com.planloom.schedule.mapper.ScheduleSettingMapper;
import com.planloom.schedule.mapper.ScheduleTemplateSlotMapper;
import com.planloom.schedule.mapper.ScheduleTemplateVersionMapper;
import com.planloom.schedule.model.entity.ActivityTag;
import com.planloom.schedule.model.entity.ScheduleException;
import com.planloom.schedule.model.entity.ScheduleExceptionRevision;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.ScheduleSetting;
import com.planloom.schedule.model.entity.ScheduleTemplateSlot;
import com.planloom.schedule.model.entity.ScheduleTemplateVersion;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import com.planloom.settings.model.vo.AffectedScheduleExceptionVO;
import com.planloom.settings.model.vo.BusinessDayExceptionIssueVO;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.TreeSet;
import java.util.TreeMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.LongFunction;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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
import static com.planloom.common.exception.ProblemCode.VERSION_CONFLICT;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT;

/**
 * 在作息读写事务中解析生效配置，并校验覆盖、处理幂等重放和记录修订。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class ScheduleServiceImpl implements ScheduleService {
    /**
     * 活动标签的修订实体类型。
     */
    private static final String TAG = "ACTIVITY_TAG";
    /**
     * 作息例外的修订实体类型。
     */
    private static final String EXCEPTION = "SCHEDULE_EXCEPTION";
    /**
     * 作息设置的修订实体类型。
     */
    private static final String SETTINGS = "SCHEDULE_SETTING";
    /**
     * 保存作息模板的幂等操作名称。
     */
    private static final String SAVE_TEMPLATE = "saveScheduleTemplate";

    /** 生效作息查询允许的最大起止日期间隔。 */
    private static final int MAX_EFFECTIVE_DATE_SPAN = 30;
    /** 星期覆盖允许的日期数。 */
    private static final int DAYS_PER_WEEK = DayOfWeek.values().length;
    /** 活动标签名称对应的持久化列。 */
    private static final String TAG_NAME_COLUMN = "name";

    private final Clock clock;
    private final BusinessDayService businessDays;
    private final ActivityTagMapper tags;
    private final ScheduleTemplateVersionMapper versions;
    private final ScheduleTemplateSlotMapper templateSlots;
    private final ScheduleExceptionMapper exceptions;
    private final ScheduleExceptionSlotMapper exceptionSlots;
    private final ScheduleExceptionRevisionMapper exceptionRevisionMapper;
    private final ScheduleSettingMapper preferences;
    private final RepetitionSettingService repetition;
    private final ScheduleSlots slots;
    private final AuditService audit;

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(long operationId, Instant now) {
        long at = now.toEpochMilli();
        for (BuiltinTag builtin : BuiltinTag.values()) {
            ActivityTag tag = new ActivityTag();
            tag.setName(builtin.label);
            tag.setCategory(builtin.category);
            tag.setBuiltinCode(builtin.name());
            tag.setIncludeInPlan(false);
            tag.setVersion(0L);
            tag.setCreatedAt(at);
            tag.setUpdatedAt(at);
            tags.insert(tag);
            audit.revision(operationId, TAG, tag.getId(), 0, "name", null, tag.getName());
            audit.revision(operationId, TAG, tag.getId(), 0, "category", null, tag.getCategory());
            audit.revision(operationId, TAG, tag.getId(), 0, "builtinCode", null, tag.getBuiltinCode());
            audit.revision(operationId, TAG, tag.getId(), 0, "includeInPlan", null, false);
        }

        ScheduleSetting settings = new ScheduleSetting();
        settings.setId(1L);
        settings.setFocusMinutes(50);
        settings.setRestMinutes(10);
        settings.setResearchAdviceEnabled(false);
        settings.setVersion(0L);
        settings.setUpdatedAt(at);
        preferences.insert(settings);
    }

    @Override
    public EffectiveScheduleDayVO effectiveDay(LocalDate date) {
        return effectiveWindow(date, date).getFirst();
    }

    @Override
    public int restMinutes() {
        return preferences.selectById(1).getRestMinutes();
    }

    @Override
    public boolean hasTemplateSlots() {
        ScheduleTemplateVersion latest = latestTemplate();
        return latest != null && templateSlots.exists(Wrappers.<ScheduleTemplateSlot>query()
            .eq("template_version_id", latest.getId()));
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
                day.source(), day.templateVersionId(), day.exceptionId(), segments, day.budget()));
        }
        return requested;
    }

    private static boolean continuous(EffectiveSlotVO previous, EffectiveSlotVO following) {
        return previous.continuesUntil() != null && following.continuedFrom() != null
            && previous.timeRange().endAt().isEqual(following.timeRange().startAt())
            && Objects.equals(previous.activityTag(), following.activityTag())
            && Objects.equals(previous.activityName(), following.activityName())
            && Objects.equals(previous.fixedOccupied(), following.fixedOccupied());
    }

    private static EffectiveSlotVO continuations(EffectiveSlotVO slot, String from, String to) {
        return new EffectiveSlotVO(slot.timeRange(), slot.startLocal(), slot.endLocal(), slot.anchoredStart(),
            slot.anchoredEnd(), slot.activityTag(), slot.activityName(), slot.fixedOccupied(), slot.allocatable(),
            slot.source(), from, to);
    }

    /**
     * 固定同一读快照，批量装载范围内可能适用的版本、例外时段与标签。
     */
    private List<EffectiveScheduleDayVO> effectiveDays(List<Day> days) {
        Day first = days.getFirst();
        Day last = days.getLast();
        ScheduleTemplateVersion prior = applicable(first.start());
        List<ScheduleTemplateVersion> templates = new ArrayList<>();
        if (prior != null) {
            templates.add(prior);
        }
        templates.addAll(versions.selectList(Wrappers.<ScheduleTemplateVersion>query()
            .gt(prior != null, "id", prior == null ? null : prior.getId())
            .eq("superseded", false).gt("effective_at", first.start().toEpochMilli())
            .lt("effective_at", last.end().toEpochMilli())
            .orderByAsc("id")));
        Map<Long, List<ScheduleTemplateSlot>> byTemplate = templateSlotsByVersion(templates);
        List<ScheduleException> records = exceptions.selectList(Wrappers.<ScheduleException>query()
            .between("business_date", first.date().toString(), last.date().toString()));
        Map<String, List<ScheduleException>> byDate = records.stream()
            .collect(Collectors.groupingBy(ScheduleException::getBusinessDate));
        Map<Long, List<ScheduleExceptionRevision>> revisions = exceptionRevisions(records);
        Map<Long, List<ScheduleExceptionSlot>> byException = slotsByException(records);
        LongFunction<ActivityTagRefVO> references = slotReferences(
            byTemplate.values().stream().flatMap(List::stream),
            byException.values().stream().flatMap(List::stream));
        return days.stream().map(day -> {
            List<ScheduleException> sameDate = byDate.getOrDefault(day.date().toString(), List.of());
            List<ScheduleExceptionRevision> changes = revisionsForDate(sameDate, revisions);
            List<ScheduleExceptionSlot> overrides = sameDate.stream()
                .flatMap(exception -> byException.getOrDefault(exception.getId(), List.of()).stream()).toList();
            return effectiveDay(day, templates, byTemplate, changes, overrides, references);
        }).toList();
    }

    private EffectiveScheduleDayVO effectiveDay(Day day, List<ScheduleTemplateVersion> templates,
        Map<Long, List<ScheduleTemplateSlot>> byTemplate, List<ScheduleExceptionRevision> changes,
        List<ScheduleExceptionSlot> exceptionEntries, LongFunction<ActivityTagRefVO> references) {
        TreeSet<Instant> boundaries = new TreeSet<>();
        boundaries.add(day.start());
        boundaries.add(day.end());
        templates.forEach(template -> addBoundary(boundaries, template.getEffectiveAt(), day));
        changes.forEach(revision -> addBoundary(boundaries, revision.getEffectiveAt(), day));

        List<EffectiveSlotVO> effective = new ArrayList<>();
        ScheduleTemplateVersion latest = null;
        Long exceptionId = null;
        Instant start = day.start();
        ScheduleSlice current = null;
        Instant sliceStart = start;
        int sliceCount = 0;
        boolean configured = false;
        for (Instant end : boundaries.tailSet(start, false)) {
            long epoch = start.toEpochMilli();
            latest = templates.reversed().stream().filter(row -> row.getEffectiveAt() <= epoch)
                .findFirst().orElse(null);
            ScheduleExceptionRevision exception = activeException(changes, epoch);
            ScheduleSlice next =
                exception == null ? new ScheduleSlice(latest, null) : new ScheduleSlice(null, exception);
            if (!next.equals(current)) {
                if (current != null) {
                    effective.addAll(resolveSlice(current, sliceStart, start, day, byTemplate, exceptionEntries,
                        references));
                }
                current = next;
                sliceStart = start;
                sliceCount++;
            }
            configured |= latest != null || exception != null;
            if (exception != null) {
                exceptionId = exception.getScheduleExceptionId();
            }
            start = end;
        }
        EffectiveScheduleSource source = EffectiveScheduleSource.UNCONFIGURED;
        if (current != null) {
            effective.addAll(resolveSlice(current, sliceStart, day.end(), day, byTemplate, exceptionEntries,
                references));
            source = sliceCount > 1 ? EffectiveScheduleSource.MIXED
                : current.exception() != null ? EffectiveScheduleSource.EXCEPTION
                    : templateSource(current.template(), day);
        }
        return new EffectiveScheduleDayVO(
            day.date(),
            day.start().atZone(day.zone()).toOffsetDateTime(),
            day.end().atZone(day.zone()).toOffsetDateTime(),
            configured,
            source,
            latest == null ? null : latest.getId().toString(),
            exceptionId == null ? null : exceptionId.toString(),
            effective,
            budget(effective, configured));
    }

    /**
     * 在一段连续时间内获胜的模板版本或例外版本。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record ScheduleSlice(ScheduleTemplateVersion template, ScheduleExceptionRevision exception) {
    }

    private List<EffectiveSlotVO> resolveSlice(ScheduleSlice slice, Instant start, Instant end, Day day,
        Map<Long, List<ScheduleTemplateSlot>> byTemplate, List<ScheduleExceptionSlot> exceptionEntries,
        LongFunction<ActivityTagRefVO> references) {
        List<EffectiveSlotVO> resolved = List.of();
        if (slice.exception() != null) {
            List<ScheduleExceptionSlot> entries = entriesForRevision(exceptionEntries, slice.exception());
            resolved = slots.resolveException(entries, day, references).slots();
        } else if (slice.template() != null) {
            EffectiveScheduleSource source = templateSource(slice.template(), day);
            List<ScheduleTemplateSlot> entries = byTemplate.getOrDefault(slice.template().getId(), List.of());
            resolved = slots.effectiveTemplate(forDay(entries, day, source), day, source, references);
        }
        return slots.segment(resolved, start, end, day);
    }

    private static ScheduleExceptionRevision activeException(List<ScheduleExceptionRevision> revisions, long epoch) {
        ScheduleExceptionRevision latest = revisions.reversed().stream().filter(row -> row.getEffectiveAt() <= epoch)
            .findFirst().orElse(null);
        return latest == null || latest.getDeleted() ? null : latest;
    }

    private static void addBoundary(Set<Instant> boundaries, long epoch, Day day) {
        Instant candidate = Instant.ofEpochMilli(epoch);
        if (candidate.isAfter(day.start()) && candidate.isBefore(day.end())) {
            boundaries.add(candidate);
        }
    }

    private static EffectiveScheduleSource templateSource(ScheduleTemplateVersion version, Day day) {
        if (version == null) {
            return EffectiveScheduleSource.UNCONFIGURED;
        }
        return hasOverride(version, day.date().getDayOfWeek().getValue())
            ? EffectiveScheduleSource.WEEKDAY_OVERRIDE : EffectiveScheduleSource.BASE_TEMPLATE;
    }

    private static List<ScheduleTemplateSlot> forDay(List<ScheduleTemplateSlot> entries, Day day,
        EffectiveScheduleSource source) {
        int weekday = source == EffectiveScheduleSource.WEEKDAY_OVERRIDE ? day.date().getDayOfWeek().getValue() : 0;
        return entries.stream().filter(entry -> entry.getWeekday() == weekday).toList();
    }

    @Override
    public EffectiveScheduleVO effective(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(MAX_EFFECTIVE_DATE_SPAN))) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "只可读取连续 31 个业务日期");
        }
        ScheduleSettingsVO settings = settingsView(preferences.selectById(1));
        return new EffectiveScheduleVO(effectiveWindow(from, to), settings.focusMinutes(),
            settings.restMinutes(), settings.researchAdviceEnabled());
    }

    @Override
    public ExceptionImpact previewExceptions(LocalDate from, Instant now, Function<LocalDate, Day> resolver) {
        List<ScheduleException> affected = exceptions.selectList(Wrappers.<ScheduleException>query()
            .ge(from != null, "business_date", from == null ? null : from.toString()).orderByAsc("business_date"));
        ArrayList<AffectedScheduleExceptionVO> output = new ArrayList<>();
        ArrayList<ExceptionPreviewFacts> facts = new ArrayList<>();
        Map<Long, List<ScheduleExceptionSlot>> byException = slotsByException(affected);
        Map<Long, List<ScheduleExceptionRevision>> revisions = exceptionRevisions(affected);
        LongFunction<ActivityTagRefVO> refs = slotReferences(Stream.empty(), byException.values().stream()
            .flatMap(List::stream));
        Map<String, List<ScheduleException>> byDate = affected.stream()
            .collect(Collectors.groupingBy(ScheduleException::getBusinessDate, TreeMap::new, Collectors.toList()));
        for (Map.Entry<String, List<ScheduleException>> entry : byDate.entrySet()) {
            LocalDate date = LocalDate.parse(entry.getKey());
            Day proposed = resolver.apply(date);
            List<ScheduleExceptionRevision> changes = revisionsForDate(entry.getValue(), revisions);
            changes.forEach(revision -> reanchorException(revision, now, proposed));
            TreeSet<Instant> boundaries = new TreeSet<>();
            boundaries.add(proposed.start());
            changes.forEach(revision -> addBoundary(boundaries, revision.getEffectiveAt(), proposed));
            List<ScheduleExceptionRevision> active = boundaries.stream()
                .map(start -> activeException(changes, start.toEpochMilli())).filter(Objects::nonNull)
                .distinct().toList();
            if (active.isEmpty()) {
                continue;
            }
            List<BusinessDayExceptionIssueVO> issues = new ArrayList<>();
            for (ScheduleExceptionRevision revision : active) {
                long id = revision.getScheduleExceptionId();
                List<ScheduleExceptionSlot> entries = entriesForRevision(byException.getOrDefault(id, List.of()),
                    revision);
                ScheduleSlots.Resolution checked = slots.resolveException(entries, proposed, refs);
                facts.add(new ExceptionPreviewFacts(id, proposed, revision.getEffectiveAt(),
                    revisionSlots(entries)));
                issues.addAll(checked.issues());
            }
            output.add(new AffectedScheduleExceptionVO(date, issues.stream().distinct().toList(),
                active.getLast().getScheduleExceptionId().toString(), issues.isEmpty()));
        }
        return new ExceptionImpact(output, audit.previewBasis("businessDayExceptionImpact", facts));
    }

    /**
     * 计算作息例外影响预览基准所用的标识、拟议业务日与原始时段。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record ExceptionPreviewFacts(long id, Day day, long effectiveAt, List<ExceptionSlotRevision> slots) {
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

    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled) {
        List<ActivityTag> records = tags.selectList(Wrappers.<ActivityTag>query()
            .eq(category != null, "category", category == null ? null : category.name())
            .isNull(!includeDisabled, "disabled_at").orderByAsc("id"));
        return new ActivityTagListVO(records.stream().map(ScheduleServiceImpl::tagView).toList(), records.size());
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<ActivityTagVO> createTag(String key, CreateActivityTagDTO request) {
        String operation = "createActivityTag";
        Replay<ActivityTagVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            null,
            saved -> tag(Long.toString(saved.resourceId())));
        if (replay != null) {
            return replay;
        }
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
        tag.setVersion(0L);
        tag.setCreatedAt(now.toEpochMilli());
        tag.setUpdatedAt(now.toEpochMilli());
        tags.insert(tag);
        long op = audit.operation(operation, false, now);
        audit.revision(op, TAG, tag.getId(), 0, "name", null, name);
        audit.revision(op, TAG, tag.getId(), 0, "category", null, category.name());
        audit.revision(op, TAG, tag.getId(), 0, "colorKey", null, tag.getColorKey());
        if (category == ActivityTagCategory.LIFE) {
            audit.revision(op, TAG, tag.getId(), 0, "includeInPlan", null, tag.getIncludeInPlan());
        }
        audit.record(key, operation, false, request, null, 201, TAG, tag.getId(), op, now);
        return new Replay<>(201, tagView(tag));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO updateTag(String id, String key, UpdateActivityTagDTO request) {
        String operation = "updateActivityTag";
        Replay<ActivityTagVO> replay = audit.replay(key, operation, false, request, id, saved -> tag(id));
        if (replay != null) {
            return replay.body();
        }
        ActivityTag row = requireTag(id);
        String name = request.name() == null ? null : validName(request.name());
        ColorKey colorKey = request.colorKey();
        String color = colorKey == null ? null : colorKey.wireValue();
        Boolean include = request.includeInPlan();
        requireLife(ActivityTagCategory.fromValue(row.getCategory()), include);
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
        ArrayList<Change> fields = new ArrayList<>();
        propose(fields, "name", row.getName(), name);
        propose(fields, "colorKey", row.getColorKey(), color);
        propose(fields, "includeInPlan", row.getIncludeInPlan(), include);
        checkFields(
            TAG,
            row.getId(),
            row.getVersion(),
            request.baseVersion(),
            fields,
            VersionConflict.OperationEnum.MODIFY);
        if (name != null && row.getDisabledAt() == null) {
            uniqueName(name, row.getId());
        }
        Instant now = clock.instant();
        long op = audit.operation(operation, false, now);
        if (changes(fields)) {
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
            revise(op, TAG, row.getId(), row.getVersion(), fields);
        }
        audit.record(key, operation, false, request, id, 200, TAG, row.getId(), op, now);
        return tagView(row);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ActivityTagVO setTagEnabled(String id, String key, VersionedActionDTO request, boolean enabled) {
        String operation = enabled ? "enableActivityTag" : "disableActivityTag";
        Replay<ActivityTagVO> replay = audit.replay(key, operation, false, request, id, saved -> tag(id));
        if (replay != null) {
            return replay.body();
        }
        ActivityTag row = requireTag(id);
        Instant now = clock.instant();
        Long next = enabled ? null : now.toEpochMilli();
        List<Change> fields = List.of(new Change("disabled", row.getDisabledAt() != null, !enabled));
        checkFields(
            TAG,
            row.getId(),
            row.getVersion(),
            request.baseVersion(),
            fields,
            VersionConflict.OperationEnum.MODIFY);
        if (enabled == (row.getDisabledAt() == null)) {
            throw new BusinessException(CONFLICT, INVALID_STATUS_TRANSITION, "活动标签已处于该状态");
        }
        if (enabled) {
            uniqueName(row.getName(), row.getId());
        } else {
            checkTagReferences(row.getId(), now);
        }
        long op = audit.operation(operation, false, now);
        row.setDisabledAt(next);
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(tags.updateById(row));
        revise(op, TAG, row.getId(), row.getVersion(), fields);
        audit.record(key, operation, false, request, id, 200, TAG, row.getId(), op, now);
        return tagView(row);
    }

    private void checkTagReferences(long id, Instant now) {
        ScheduleTemplateVersion currentVersion = applicable(now);
        ScheduleTemplateVersion latest = latestTemplate();
        int current = countTag(currentVersion, id);
        int upcoming = latest != null && latest.getEffectiveAt() > now.toEpochMilli() ? countTag(latest, id) : 0;
        LocalDate today = businessDays.currentDate(now);
        List<LocalDate> dates =
            exceptions.referencedDates(id, today.toString()).stream().map(LocalDate::parse).toList();
        if (current + upcoming > 0 || !dates.isEmpty()) {
            throw new BusinessException(
                CONFLICT,
                ACTIVITY_TAG_IN_USE,
                "活动标签仍被作息引用",
                problem -> problem
                    .setActivityTagReferences(new ProblemActivityTagReferences(current, upcoming, dates)));
        }
    }

    private int countTag(ScheduleTemplateVersion version, long tagId) {
        return version == null ? 0 : Math.toIntExact(templateSlots.selectCount(Wrappers.<ScheduleTemplateSlot>query()
            .eq("template_version_id", version.getId()).eq("activity_tag_id", tagId)));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleSettingsVO updateSettings(String key, UpdateScheduleSettingsDTO request) {
        String operation = "updateScheduleSettings";
        Replay<ScheduleSettingsVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            null,
            saved -> settingsView(preferences.selectById(1)));
        if (replay != null) {
            return replay.body();
        }
        ScheduleSetting row = preferences.selectById(1);
        ArrayList<Change> fields = new ArrayList<>();
        propose(fields, "focusMinutes", row.getFocusMinutes(), request.focusMinutes());
        propose(fields, "restMinutes", row.getRestMinutes(), request.restMinutes());
        propose(fields, "researchAdviceEnabled", row.getResearchAdviceEnabled(), request.researchAdviceEnabled());
        checkFields(
            SETTINGS,
            row.getId(),
            row.getVersion(),
            request.baseVersion(),
            fields,
            VersionConflict.OperationEnum.MODIFY);
        Instant now = clock.instant();
        long op = audit.operation(operation, false, now);
        if (changes(fields)) {
            if (request.focusMinutes() != null) {
                row.setFocusMinutes(request.focusMinutes());
            }
            if (request.restMinutes() != null) {
                row.setRestMinutes(request.restMinutes());
            }
            if (request.researchAdviceEnabled() != null) {
                row.setResearchAdviceEnabled(request.researchAdviceEnabled());
            }
            row.setUpdatedAt(now.toEpochMilli());
            requireUpdated(preferences.updateById(row));
            revise(op, SETTINGS, row.getId(), row.getVersion(), fields);
        }
        audit.record(key, operation, false, request, null, 200, SETTINGS, row.getId(), op, now);
        return settingsView(row);
    }

    private static void requireUpdated(int affected) {
        if (affected != 1) {
            throw new IllegalStateException("作息写事务未更新已锁定的记录");
        }
    }

    /**
     * 用于检测字段冲突和写入修订的候选字段及其前后值。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Change(String field, Object before, Object after) {
    }

    private static void propose(List<Change> fields, String field, Object before, Object after) {
        if (after != null) {
            fields.add(new Change(field, before, after));
        }
    }

    private static boolean changes(List<Change> fields) {
        return fields.stream().anyMatch(change -> ObjectUtil.notEqual(change.before(), change.after()));
    }

    private void revise(long operation, String type, long id, long version, List<Change> changes) {
        changes.stream().filter(change -> ObjectUtil.notEqual(change.before(), change.after()))
            .forEach(change -> audit.revision(
                operation,
                type,
                id,
                version,
                change.field(),
                change.before(),
                change.after()));
    }

    private void checkFields(String type, long id, long current, long base, List<Change> changes,
        VersionConflict.OperationEnum operation) {
        if (changes.isEmpty() || base > current) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "缺少有效的修改字段或编辑版本");
        }
        if (base == current) {
            return;
        }
        ArrayList<VersionConflictField> conflicts = new ArrayList<>();
        for (Change change : changes) {
            audit.source(type, id, change.field(), base).ifPresent(source -> conflicts.add(new VersionConflictField(
                change.field(),
                fieldValue(change.field(), change.before()),
                operation == VersionConflict.OperationEnum.MODIFY
                    ? JsonNullable.of(fieldValue(change.field(), change.after()))
                    : JsonNullable.undefined(),
                source)));
        }
        if (!conflicts.isEmpty()) {
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "修改字段已有更新",
                problem -> problem.setVersionConflict(new VersionConflict(current, operation, conflicts)));
        }
    }

    private static FieldValue fieldValue(String field, Object value) {
        return switch (value) {
            case null -> null;
            case Boolean bool -> FieldValue.bool(bool);
            case Integer number -> FieldValue.integer(number.longValue());
            case String text when field.equals("colorKey") -> FieldValue.enumValue(text);
            case String text -> FieldValue.text(text);
            default -> throw new IllegalArgumentException("Unsupported schedule field");
        };
    }

    private static OffsetDateTime offset(Long epoch) {
        return epoch == null ? null : Instant.ofEpochMilli(epoch).atOffset(ZoneOffset.UTC);
    }

    private static ScheduleSettingsVO settingsView(ScheduleSetting settings) {
        return new ScheduleSettingsVO(settings.getVersion(), settings.getFocusMinutes(), settings.getRestMinutes(),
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
        if (row.getBuiltinCode() == null || ActivityTagCategory.LIFE.name().equals(row.getCategory())) {
            actions.add(ActivityTagAction.UPDATE);
        }
        actions.add(row.getDisabledAt() == null ? ActivityTagAction.DISABLE : ActivityTagAction.ENABLE);
        return new ActivityTagVO(
            row.getId().toString(),
            row.getVersion(),
            row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()),
            row.getBuiltinCode(),
            row.getColorKey() == null ? null : ColorKey.fromValue(row.getColorKey()),
            row.getIncludeInPlan(),
            offset(row.getDisabledAt()),
            actions);
    }

    private static ActivityTagRefVO reference(ActivityTag row) {
        return new ActivityTagRefVO(row.getId().toString(), row.getName(),
            ActivityTagCategory.fromValue(row.getCategory()), row.getBuiltinCode(), row.getColorKey());
    }

    private LongFunction<ActivityTagRefVO> slotReferences(Stream<ScheduleTemplateSlot> week,
        Stream<ScheduleExceptionSlot> exceptions) {
        Set<Long> ids = Stream.concat(week.map(ScheduleTemplateSlot::getActivityTagId),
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
    public SchedulePageVO page(LocalDate selected) {
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        LocalDate date = selected == null ? today : selected;
        ScheduleTemplateVersion latest = latestTemplate();
        Day day = businessDays.day(date);
        List<ActivityTag> allTags = tags.selectList(Wrappers.<ActivityTag>query().orderByAsc("id"));
        Map<Long, ActivityTagRefVO> refs =
            allTags.stream().collect(Collectors.toMap(ActivityTag::getId, ScheduleServiceImpl::reference));
        ArrayList<ScheduleExceptionVO> upcoming = new ArrayList<>();
        ArrayList<ScheduleExceptionSummaryVO> expired = new ArrayList<>();
        List<ScheduleException> records = exceptions.selectList(Wrappers.<ScheduleException>query()
            .eq("deleted", false).orderByAsc("business_date"));
        for (ScheduleException exception : records) {
            ScheduleExceptionVO view = exceptionView(exception, today);
            if (view.editable()) {
                upcoming.add(view);
            } else {
                expired.add(new ScheduleExceptionSummaryVO(view.exceptionId(), view.businessDate(),
                    view.changedSlotSummary()));
            }
        }
        List<EffectiveScheduleDayVO> nextSevenDays = effectiveWindow(today, today.plusDays(6));
        EffectiveScheduleDayVO selectedDay = nextSevenDays.stream().filter(entry -> entry.businessDate().equals(date))
            .findFirst().orElseGet(() -> effectiveDay(date));
        boolean todayHasException = exceptionAt(today) != null;
        List<ScheduleAction> actions = date.isBefore(today) ? List.of(ScheduleAction.SAVE_TEMPLATE)
            : List.of(ScheduleAction.SAVE_TEMPLATE, ScheduleAction.CREATE_EXCEPTION);
        return new SchedulePageVO(
            latest != null,
            new DayBoundaryVO(day.boundary(), day.zone().getId()),
            latest == null ? null : template(latest, rows(latest), refs::get),
            !todayHasException && latest != null && latest.getEffectiveAt() > now.toEpochMilli(),
            todayHasException,
            selectedDay,
            nextSevenDays,
            new ScheduleExceptionsVO(upcoming, expired),
            allTags.stream().map(ScheduleServiceImpl::tagView).toList(),
            settingsView(preferences.selectById(1)),
            repetition.defaults(),
            actions,
            List.of());
    }

    @Override
    public ScheduleTemplateVO version(String id) {
        ScheduleTemplateVersion row = versions.selectById(identifier(id));
        if (row == null) {
            throw notFound("作息模板版本不存在");
        }
        List<ScheduleTemplateSlot> entries = rows(row);
        return template(row, entries, slotReferences(entries.stream(), Stream.empty()));
    }

    @Override
    public ScheduleTemplateVersionPageVO versionHistory(String before, Integer limit) {
        ScheduleTemplateVersion anchor = before == null ? null : versions.selectById(identifier(before));
        if (before != null && anchor == null) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "无效的配置历史游标");
        }
        List<ScheduleTemplateVersion> page = versions.selectPage(new Page<>(1, limit + 1, false),
            Wrappers.<ScheduleTemplateVersion>query()
                .and(anchor != null, query -> query.lt("effective_at", anchor.getEffectiveAt())
                    .or(tie -> tie.eq("effective_at", anchor.getEffectiveAt()).lt("id", anchor.getId())))
                .orderByDesc("effective_at", "id"))
            .getRecords();
        boolean more = page.size() > limit;
        List<ScheduleTemplateVersionVO> output = page.stream().limit(limit).map(ScheduleServiceImpl::versionView)
            .toList();
        return new ScheduleTemplateVersionPageVO(output, Math.toIntExact(versions.selectCount(null)),
            more ? output.getLast().versionId() : null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void reanchorPendingSchedule(Instant now) {
        ScheduleTemplateVersion latest = latestTemplate();
        if (latest != null && latest.getEffectiveAt() > now.toEpochMilli()) {
            latest.setEffectiveAt(businessDays.day(businessDays.currentDate(now)).end().toEpochMilli());
            versions.updateById(latest);
        }
        List<ScheduleExceptionRevision> pending = exceptionRevisionMapper.selectList(
            Wrappers.<ScheduleExceptionRevision>query().gt("effective_at", now.toEpochMilli()));
        if (pending.isEmpty()) {
            return;
        }
        Map<Long, LocalDate> dates = exceptions.selectByIds(pending.stream()
            .map(ScheduleExceptionRevision::getScheduleExceptionId).distinct().toList()).stream()
            .collect(Collectors.toMap(ScheduleException::getId, row -> LocalDate.parse(row.getBusinessDate())));
        Map<LocalDate, Day> intervals = businessDays.days(Set.copyOf(dates.values()));
        for (ScheduleExceptionRevision revision : pending) {
            Day day = intervals.get(dates.get(revision.getScheduleExceptionId()));
            if (reanchorException(revision, now, day)) {
                exceptionRevisionMapper.updateById(revision);
            }
        }
    }

    private static boolean reanchorException(ScheduleExceptionRevision revision, Instant now, Day proposed) {
        long effective = revision.getEffectiveAt();
        long newStart = proposed.start().toEpochMilli();
        if (effective <= now.toEpochMilli() || effective == newStart) {
            return false;
        }
        revision.setEffectiveAt(newStart);
        return true;
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<ScheduleTemplateVersionVO> saveTemplate(String key, SaveScheduleTemplateDTO request) {
        Replay<ScheduleTemplateVersionVO> replay = audit.replay(key, SAVE_TEMPLATE, false, request, null,
            saved -> versionView(versions.selectById(saved.resourceId())));
        if (replay != null) {
            return replay;
        }
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        List<ScheduleTemplateSlotDTO> raw = Stream.concat(request.baseSlots().stream(),
            request.weekdayOverrides().stream().flatMap(override -> override.slots().stream())).toList();
        Set<Long> active = activeTags(raw.stream().map(ScheduleTemplateSlotDTO::activityTagId).toList());
        List<ScheduleTemplateSlot> drafted = draftSlots(0, request.baseSlots(), active);
        int mask = 0;
        for (WeekdayOverrideDTO override : request.weekdayOverrides()) {
            int flag = weekdayFlag(override.weekday());
            if ((mask & flag) != 0) {
                throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "同一个星期只能设置一份覆盖");
            }
            mask |= flag;
            drafted.addAll(draftSlots(override.weekday(), override.slots(), active));
        }
        long operation = audit.operation(SAVE_TEMPLATE, false, now);
        Instant effectiveAt = request.todayRemaining() == TodayRemaining.KEEP_OLD && exceptionAt(today) == null
            ? businessDays.day(today).end() : now;
        ScheduleTemplateVersion row = new ScheduleTemplateVersion();
        row.setEffectiveAt(effectiveAt.toEpochMilli());
        row.setSavedAt(now.toEpochMilli());
        row.setWeekdayMask(mask);
        row.setOperationId(operation);
        row.setSuperseded(false);
        versions.update(Wrappers.<ScheduleTemplateVersion>update()
            .gt("effective_at", now.toEpochMilli()).eq("superseded", false).set("superseded", true));
        versions.insert(row);
        for (ScheduleTemplateSlot slot : drafted) {
            slot.setTemplateVersionId(row.getId());
            templateSlots.insert(slot);
        }
        audit.record(key, SAVE_TEMPLATE, false, request, null, 201,
            "SCHEDULE_TEMPLATE_VERSION", row.getId(), operation, now);
        return new Replay<>(201, versionView(row));
    }

    private List<ScheduleTemplateSlot> draftSlots(int weekday, List<ScheduleTemplateSlotDTO> requested,
        Set<Long> active) {
        List<ScheduleTemplateSlot> draft = new ArrayList<>(requested.size());
        for (ScheduleTemplateSlotDTO dto : requested) {
            ScheduleTemplateSlot row = new ScheduleTemplateSlot();
            row.setWeekday(weekday);
            row.setStartTime(dto.startTime());
            row.setEndTime(dto.endTime());
            row.setActivityTagId(activeTag(dto.activityTagId(), active));
            row.setActivityName(dto.activityName());
            row.setFixedOccupied(dto.fixedOccupied());
            draft.add(row);
        }
        List<CoverageIssueVO> issues = slots.overlaps(draft, weekday == 0 ? null : weekday);
        if (!issues.isEmpty()) {
            throw coverageFailure(issues);
        }
        return draft;
    }

    private static ScheduleTemplateVO template(ScheduleTemplateVersion version, List<ScheduleTemplateSlot> entries,
        LongFunction<ActivityTagRefVO> refs) {
        List<ScheduleTemplateSlotVO> base = templateViews(entries, 0, refs);
        List<WeekdayOverrideVO> overrides = IntStream.rangeClosed(1, DAYS_PER_WEEK)
            .filter(weekday -> hasOverride(version, weekday))
            .mapToObj(weekday -> new WeekdayOverrideVO(weekday, templateViews(entries, weekday, refs))).toList();
        return new ScheduleTemplateVO(versionView(version), base, overrides);
    }

    private static List<ScheduleTemplateSlotVO> templateViews(List<ScheduleTemplateSlot> entries, int weekday,
        LongFunction<ActivityTagRefVO> refs) {
        return entries.stream().filter(row -> row.getWeekday() == weekday)
            .map(row -> ScheduleSlots.templateSlot(row, refs.apply(row.getActivityTagId()))).toList();
    }

    private static boolean hasOverride(ScheduleTemplateVersion row, int weekday) {
        return (row.getWeekdayMask() & weekdayFlag(weekday)) != 0;
    }

    private static int weekdayFlag(int weekday) {
        return 1 << (weekday - 1);
    }

    private List<ScheduleTemplateSlot> rows(ScheduleTemplateVersion version) {
        return version == null ? List.of() : templateSlots.selectList(Wrappers.<ScheduleTemplateSlot>query()
            .eq("template_version_id", version.getId()).orderByAsc("weekday", "start_time"));
    }

    private ScheduleTemplateVersion applicable(Instant at) {
        return versions.selectOne(Wrappers.<ScheduleTemplateVersion>query()
            .eq("superseded", false).le("effective_at", at.toEpochMilli()).orderByDesc("id").last("LIMIT 1"));
    }

    private ScheduleTemplateVersion latestTemplate() {
        return versions.selectOne(Wrappers.<ScheduleTemplateVersion>query().orderByDesc("id").last("LIMIT 1"));
    }

    private static ScheduleTemplateVersionVO versionView(ScheduleTemplateVersion row) {
        return new ScheduleTemplateVersionVO(row.getId().toString(), offset(row.getEffectiveAt()),
            offset(row.getSavedAt()), row.getSuperseded());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO createException(String key, CreateScheduleExceptionDTO request) {
        String operation = "createScheduleException";
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<ScheduleExceptionVO> replay = audit.replay(
            key, operation, false, request, null, saved -> exceptionView(requireException(saved.resourceId()), today));
        if (replay != null) {
            return replay.body();
        }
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
        ScheduleSlots.Resolution resolved = validateException(draft, day,
            slotReferences(Stream.empty(), draft.stream()));
        ScheduleException row = new ScheduleException();
        row.setBusinessDate(date.toString());
        row.setVersion(0L);
        row.setCreatedAt(now.toEpochMilli());
        row.setUpdatedAt(now.toEpochMilli());
        row.setDeleted(false);
        exceptions.insert(row);
        recordExceptionRevision(row, draft, exceptionEffectiveAt(date, today, now));
        long op = audit.operation(operation, false, now);
        audit.revision(op, EXCEPTION, row.getId(), row.getVersion(), "businessDate", null, date);
        audit.revision(op, EXCEPTION, row.getId(), row.getVersion(), "slots", null, slotHistory(resolved.slots()));
        audit.record(key, operation, false, request, null, 201, EXCEPTION, row.getId(), op, now);
        return exceptionView(row, today);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO updateException(String id, String key, UpdateScheduleExceptionDTO request) {
        String operation = "updateScheduleException";
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        Replay<ScheduleExceptionVO> replay = audit.replay(
            key, operation, false, request, id, saved -> exceptionView(requireException(saved.resourceId()), today));
        if (replay != null) {
            return replay.body();
        }
        ScheduleException row = requireException(identifier(id));
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        checkExceptionDate(date, today);
        Day day = businessDays.day(date);
        List<ScheduleExceptionSlot> before = storedExceptionSlots(row);
        List<ScheduleExceptionSlot> draft = exceptionDraft(request.slots());
        LongFunction<ActivityTagRefVO> refs =
            slotReferences(Stream.empty(), Stream.concat(before.stream(), draft.stream()));
        ScheduleSlots.Resolution resolved = validateException(draft, day, refs);
        List<EffectiveSlotVO> currentSlots = validateException(before, day, refs).slots();
        checkExceptionVersion(row, request.baseVersion(), currentSlots, resolved.slots(),
            VersionConflict.OperationEnum.MODIFY);
        long op = audit.operation(operation, false, now);
        if (!revisionSlots(before).equals(revisionSlots(draft))) {
            row.setUpdatedAt(now.toEpochMilli());
            requireUpdated(exceptions.updateById(row));
            recordExceptionRevision(row, draft, exceptionEffectiveAt(date, today, now));
            audit.revision(op, EXCEPTION, row.getId(), row.getVersion(), "slots",
                slotHistory(currentSlots), slotHistory(resolved.slots()));
        }
        audit.record(key, operation, false, request, id, 200, EXCEPTION, row.getId(), op, now);
        return exceptionView(row, today);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteException(String id, String key, Long baseVersion) {
        String operation = "deleteScheduleException";
        if (audit.replay(key, operation, false, baseVersion, id, saved -> null) != null) {
            return;
        }
        Instant now = clock.instant();
        LocalDate today = businessDays.currentDate(now);
        ScheduleException row = requireException(identifier(id));
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        checkExceptionDate(date, today);
        List<ScheduleExceptionSlot> before = storedExceptionSlots(row);
        ScheduleSlots.Resolution resolved = validateException(before, businessDays.day(date),
            slotReferences(Stream.empty(), before.stream()));
        checkExceptionVersion(row, baseVersion, resolved.slots(), null, VersionConflict.OperationEnum.DELETE);
        long op = audit.operation(operation, false, now);
        row.setDeleted(true);
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(exceptions.updateById(row));
        recordExceptionRevision(row, List.of(), exceptionEffectiveAt(date, today, now));
        audit.revision(op, EXCEPTION, row.getId(), row.getVersion(), "slots", slotHistory(resolved.slots()), null);
        audit.record(key, operation, false, baseVersion, id, 200, EXCEPTION, row.getId(), op, now);
    }

    private static long exceptionEffectiveAt(LocalDate date, LocalDate today, Instant now) {
        // 未来例外锚定到目标业务日起点，修改日界或时区后仍然覆盖整日。
        return date.equals(today) ? now.toEpochMilli() : Long.MIN_VALUE;
    }

    private void checkExceptionVersion(ScheduleException row, long base, List<EffectiveSlotVO> current,
        List<EffectiveSlotVO> proposed, VersionConflict.OperationEnum operation) {
        if (base > row.getVersion()) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "无效的编辑版本");
        }
        audit.source(EXCEPTION, row.getId(), "slots", base).ifPresent(source -> {
            VersionConflictField field = new VersionConflictField(
                "slots",
                slotValue(current),
                proposed == null ? JsonNullable.undefined() : JsonNullable.of(slotValue(proposed)),
                source);
            throw new BusinessException(CONFLICT, VERSION_CONFLICT, "作息例外时段已有更新",
                problem -> problem.setVersionConflict(new VersionConflict(
                    row.getVersion(),
                    operation,
                    List.of(field))));
        });
    }

    private static FieldValue slotValue(List<EffectiveSlotVO> slots) {
        return FieldValue.scheduleSlots(slots.stream()
            .map(slot -> new SlotValue(slot.startLocal(), slot.endLocal(), slot.anchoredStart(),
                slot.anchoredEnd(), new PreviewRefVO(RefTargetType.ACTIVITY_TAG,
                    slot.activityTag().activityTagId(), slot.activityTag().name(), false)))
            .toList());
    }

    private static List<ExceptionSlotHistory> slotHistory(List<EffectiveSlotVO> slots) {
        return slots.stream().map(slot -> new ExceptionSlotHistory(slot.startLocal(), slot.endLocal(),
            slot.anchoredStart(), slot.anchoredEnd(), slot.activityTag().activityTagId())).toList();
    }

    /**
     * 按保存时有效的业务日记录锚定端点。历史渲染再按标识解析标签。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record ExceptionSlotHistory(String startLocal, String endLocal, boolean anchoredStart, boolean anchoredEnd,
        String activityTagId) {
    }

    /**
     * 写入修订历史和预览基准的作息例外时段值，保留原始本地端点与偏移。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record ExceptionSlotRevision(String startLocal, Integer startOffsetMinutes, String endLocal,
        Integer endOffsetMinutes, String activityTagId, String activityName,
        boolean fixedOccupied) {
    }

    private static List<ExceptionSlotRevision> revisionSlots(List<ScheduleExceptionSlot> rows) {
        return rows.stream().map(row -> new ExceptionSlotRevision(
            row.getStartLocal(),
            row.getStartOffsetMinutes(),
            row.getEndLocal(),
            row.getEndOffsetMinutes(),
            row.getActivityTagId().toString(),
            row.getActivityName(),
            row.getFixedOccupied())).toList();
    }

    private void recordExceptionRevision(ScheduleException row, List<ScheduleExceptionSlot> replacement,
        long effectiveAt) {
        ScheduleExceptionRevision revision = new ScheduleExceptionRevision();
        revision.setScheduleExceptionId(row.getId());
        revision.setExceptionVersion(row.getVersion());
        revision.setEffectiveAt(effectiveAt);
        revision.setDeleted(row.getDeleted());
        exceptionRevisionMapper.insert(revision);
        for (ScheduleExceptionSlot slot : replacement) {
            slot.setScheduleExceptionId(row.getId());
            slot.setExceptionVersion(row.getVersion());
            exceptionSlots.insert(slot);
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
            row.setActivityName(dto.activityName().orElse(null));
            row.setFixedOccupied(dto.fixedOccupied());
            result.add(row);
        }
        return result;
    }

    private ScheduleSlots.Resolution validateException(List<ScheduleExceptionSlot> entries, Day day,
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
                null,
                day.date())).toList();
            throw coverageFailure(diagnostics);
        }
        return checked;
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
            .eq("business_date", date.toString()).eq("deleted", false));
    }

    private ScheduleException requireException(long id) {
        ScheduleException row = exceptions.selectById(id);
        if (row == null || row.getDeleted()) {
            throw notFound("作息例外不存在");
        }
        return row;
    }

    private Map<Long, List<ScheduleTemplateSlot>> templateSlotsByVersion(Collection<ScheduleTemplateVersion> rows) {
        if (rows.isEmpty()) {
            return Map.of();
        }
        return templateSlots.selectList(Wrappers.<ScheduleTemplateSlot>query()
            .in("template_version_id", rows.stream().map(ScheduleTemplateVersion::getId).toList())
            .orderByAsc("weekday", "start_time")).stream()
            .collect(Collectors.groupingBy(ScheduleTemplateSlot::getTemplateVersionId));
    }

    private static List<ScheduleExceptionRevision> revisionsForDate(List<ScheduleException> records,
        Map<Long, List<ScheduleExceptionRevision>> revisions) {
        return records.stream().flatMap(row -> revisions.getOrDefault(row.getId(), List.of()).stream())
            .sorted(Comparator.comparing(ScheduleExceptionRevision::getId)).toList();
    }

    private static List<ScheduleExceptionSlot> entriesForRevision(List<ScheduleExceptionSlot> entries,
        ScheduleExceptionRevision revision) {
        return entries.stream().filter(slot -> slot.getScheduleExceptionId().equals(revision.getScheduleExceptionId())
            && slot.getExceptionVersion().equals(revision.getExceptionVersion())).toList();
    }

    private Map<Long, List<ScheduleExceptionRevision>> exceptionRevisions(Collection<ScheduleException> records) {
        if (records.isEmpty()) {
            return Map.of();
        }
        return exceptionRevisionMapper.selectList(Wrappers.<ScheduleExceptionRevision>query()
            .in("schedule_exception_id", records.stream().map(ScheduleException::getId).toList())
            .orderByAsc("exception_version")).stream()
            .collect(Collectors.groupingBy(ScheduleExceptionRevision::getScheduleExceptionId));
    }

    private Map<Long, List<ScheduleExceptionSlot>> slotsByException(Collection<ScheduleException> records) {
        if (records.isEmpty()) {
            return Map.of();
        }
        return exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .in("schedule_exception_id", records.stream().map(ScheduleException::getId).toList())
            .orderByAsc("id")).stream()
            .collect(Collectors.groupingBy(ScheduleExceptionSlot::getScheduleExceptionId));
    }

    private List<ScheduleExceptionSlot> storedExceptionSlots(ScheduleException row) {
        return exceptionSlots.selectList(Wrappers.<ScheduleExceptionSlot>query()
            .eq("schedule_exception_id", row.getId()).eq("exception_version", row.getVersion()).orderByAsc("id"));
    }

    private ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        Day day = businessDays.day(date);
        ScheduleTemplateVersion version = applicable(day.end().minusMillis(1));
        EffectiveScheduleSource source = templateSource(version, day);
        List<ScheduleTemplateSlot> template = forDay(rows(version), day, source);
        List<ScheduleExceptionSlot> overrides = storedExceptionSlots(row);
        LongFunction<ActivityTagRefVO> refs = slotReferences(template.stream(), overrides.stream());
        ScheduleExceptionRevision revision =
            exceptionRevisionMapper.selectOne(Wrappers.<ScheduleExceptionRevision>query()
                .eq("schedule_exception_id", row.getId()).eq("exception_version", row.getVersion()));
        long effective = revision.getEffectiveAt();
        Instant effectiveAt = effective == Long.MIN_VALUE ? day.start() : Instant.ofEpochMilli(effective);
        return exceptionView(row, today, slots.resolveException(overrides, day, refs).slots(),
            slots.effectiveTemplate(template, day, source, refs), effectiveAt.atZone(day.zone()).toOffsetDateTime());
    }

    private static ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today,
        List<EffectiveSlotVO> entries, List<EffectiveSlotVO> baseline, OffsetDateTime effectiveAt) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        List<String> summary =
            entries.stream()
                .filter(entry -> baseline.stream()
                    .noneMatch(slot -> slot.timeRange().equals(entry.timeRange())
                        && slot.activityTag().equals(entry.activityTag())
                        && ObjectUtil.equal(slot.activityName(), entry.activityName())
                        && ObjectUtil.equal(slot.fixedOccupied(), entry.fixedOccupied())))
                .map(entry -> entry.startLocal().substring(11) + "–" + entry.endLocal().substring(11)
                    + " " + entry.activityTag().name())
                .toList();
        return new ScheduleExceptionVO(
            row.getId().toString(),
            row.getVersion(),
            date,
            effectiveAt,
            entries,
            summary,
            !date.isBefore(today));
    }

    /**
     * 规划空间初始化时写入的内置活动标签及其类别。
     *
     * @author silas
     * @since 2026-11-20
     */
    private enum BuiltinTag {
        /**
         * 学习任务标签。
         */
        STUDY("学习", "TASK"),
        /**
         * 复习任务标签。
         */
        REVIEW("复习", "TASK"),
        /**
         * 实践任务标签。
         */
        PRACTICE("实践", "TASK"),
        /**
         * 工作任务标签。
         */
        WORK("工作", "TASK"),
        /**
         * 规划任务标签。
         */
        PLANNING("规划", "TASK"),
        /**
         * 用餐生活标签。
         */
        MEAL("用餐", "LIFE"),
        /**
         * 运动生活标签。
         */
        EXERCISE("运动", "LIFE"),
        /**
         * 睡眠生活标签。
         */
        SLEEP("睡眠", "LIFE"),
        /**
         * 休息生活标签。
         */
        REST("休息", "LIFE"),
        /**
         * 自由活动标签，归于生活类。
         */
        FREE("自由", "LIFE");

        private final String label;
        private final String category;

        BuiltinTag(String label, String category) {
            this.label = label;
            this.category = category;
        }
    }
}
