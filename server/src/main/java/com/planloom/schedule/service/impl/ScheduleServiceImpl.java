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
import com.planloom.common.exception.ProblemWeekTemplateChanged;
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
import com.planloom.schedule.model.dto.SaveWeekTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.dto.WeekTemplateDraftDTO;
import com.planloom.schedule.model.dto.WeekTemplateSlotDTO;
import com.planloom.schedule.model.enums.ActivityTagAction;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.enums.ColorKey;
import com.planloom.schedule.model.enums.CoverageIssueKind;
import com.planloom.schedule.model.enums.EffectiveScheduleSource;
import com.planloom.schedule.model.enums.ScheduleAction;
import com.planloom.schedule.model.enums.ScheduleBlockReason;
import com.planloom.schedule.model.enums.WeekTemplateVersionState;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.BudgetDeltaVO;
import com.planloom.schedule.model.vo.BudgetVO;
import com.planloom.schedule.model.vo.CoverageIssueVO;
import com.planloom.schedule.model.vo.CoverageVO;
import com.planloom.schedule.model.vo.DayBoundaryVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.EffectiveSlotVO;
import com.planloom.schedule.model.vo.ScheduleBlockedActionVO;
import com.planloom.schedule.model.vo.ScheduleExceptionSummaryVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.ScheduleExceptionsVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.TagMinutesVO;
import com.planloom.schedule.model.vo.WeekTemplatePreviewVO;
import com.planloom.schedule.model.vo.WeekTemplateSlotVO;
import com.planloom.schedule.model.vo.WeekTemplateVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionPageVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionSummaryVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionVO;
import com.planloom.schedule.model.vo.WeekdayChangeVO;
import com.planloom.schedule.model.vo.WeekdayDateVO;
import com.planloom.repetition.service.RepetitionSettingService;
import com.planloom.schedule.mapper.ActivityTagMapper;
import com.planloom.schedule.mapper.ScheduleExceptionMapper;
import com.planloom.schedule.mapper.ScheduleExceptionSlotMapper;
import com.planloom.schedule.mapper.ScheduleSettingMapper;
import com.planloom.schedule.mapper.WeekTemplateSlotMapper;
import com.planloom.schedule.mapper.WeekTemplateVersionMapper;
import com.planloom.schedule.model.entity.ActivityTag;
import com.planloom.schedule.model.entity.ScheduleException;
import com.planloom.schedule.model.entity.ScheduleExceptionSlot;
import com.planloom.schedule.model.entity.ScheduleSetting;
import com.planloom.schedule.model.entity.WeekTemplateSlot;
import com.planloom.schedule.model.entity.WeekTemplateVersion;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.model.enums.BusinessDayExceptionIssueKind;
import com.planloom.settings.model.vo.AffectedScheduleExceptionVO;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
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
import static com.planloom.common.exception.ProblemCode.PREVIEW_OUTDATED;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_COVERAGE_INVALID;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_EXCEPTION_EXISTS;
import static com.planloom.common.exception.ProblemCode.SCHEDULE_NOT_CONFIGURED;
import static com.planloom.common.exception.ProblemCode.VALIDATION_FAILED;
import static com.planloom.common.exception.ProblemCode.VERSION_CONFLICT;
import static com.planloom.common.exception.ProblemCode.WEEK_TEMPLATE_CHANGED;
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
     * 保存周模板的幂等操作名称。
     */
    private static final String SAVE_TEMPLATE = "saveWeekTemplate";

    /** 生效作息查询允许的最大起止日期间隔。 */
    private static final int MAX_EFFECTIVE_DATE_SPAN = 30;
    /** 周模板覆盖的日期数。 */
    private static final int DAYS_PER_WEEK = DayOfWeek.values().length;
    /** 活动标签名称对应的持久化列。 */
    private static final String TAG_NAME_COLUMN = "name";

    private final Clock clock;
    private final BusinessDayService businessDays;
    private final ActivityTagMapper tags;
    private final WeekTemplateVersionMapper versions;
    private final WeekTemplateSlotMapper weeklySlots;
    private final ScheduleExceptionMapper exceptions;
    private final ScheduleExceptionSlotMapper exceptionSlots;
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
        return effectiveDay(date, null);
    }

    @Override
    public int restMinutes() {
        return preferences.selectById(1).getRestMinutes();
    }

    private EffectiveScheduleDayVO effectiveDay(LocalDate date, LongFunction<ActivityTagRefVO> references) {
        Day day = businessDays.day(date);
        WeekTemplateVersion version = applicable(date);
        ScheduleException exception = exceptionAt(date);
        List<WeekTemplateSlot> week = weekSlots(version);
        List<ScheduleExceptionSlot> overrides = exception == null ? List.of() : storedExceptionSlots(exception);
        return effectiveDay(day, version, exception, week, overrides,
            references == null ? slotReferences(week.stream(), overrides.stream()) : references);
    }

    private EffectiveScheduleDayVO effectiveDay(Day day, WeekTemplateVersion version, ScheduleException exception,
        List<WeekTemplateSlot> week, List<ScheduleExceptionSlot> overrides, LongFunction<ActivityTagRefVO> references) {
        EffectiveScheduleSource source = exception != null ? EffectiveScheduleSource.EXCEPTION
            : version != null ? EffectiveScheduleSource.WEEK_TEMPLATE : EffectiveScheduleSource.NOT_CONFIGURED;
        List<EffectiveSlotVO> effective = exception != null ? slots.resolveException(overrides, day, references).slots()
            : version != null ? slots.effectiveTemplate(week, day, references) : List.<EffectiveSlotVO>of();
        return new EffectiveScheduleDayVO(
            day.date(),
            day.start().atZone(day.zone()).toOffsetDateTime(),
            day.end().atZone(day.zone()).toOffsetDateTime(),
            source != EffectiveScheduleSource.NOT_CONFIGURED,
            source,
            versionId(version),
            exception == null ? null : exception.getId().toString(),
            effective,
            budget(effective, source != EffectiveScheduleSource.NOT_CONFIGURED));
    }

    public EffectiveScheduleVO effective(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(MAX_EFFECTIVE_DATE_SPAN))) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "只可读取连续 31 个业务日期");
        }
        WeekTemplateVersion base = applicable(from);
        String firstVersion = base == null ? from.toString() : base.getEffectiveFromDate();
        List<WeekTemplateVersion> relevantVersions = versions.selectList(Wrappers.<WeekTemplateVersion>query()
            .between("effective_from_date", firstVersion, to.toString())
            .orderByDesc("effective_from_date"));
        Map<Long, List<WeekTemplateSlot>> weekByVersion = weekSlotsByVersion(relevantVersions);
        Map<String, ScheduleException> exceptionsByDate = exceptions.selectList(Wrappers.<ScheduleException>query()
            .between("business_date", from.toString(), to.toString())).stream()
            .collect(Collectors.toMap(ScheduleException::getBusinessDate, Function.identity()));
        Map<Long, List<ScheduleExceptionSlot>> exceptionById = slotsByException(exceptionsByDate.values());
        LongFunction<ActivityTagRefVO> refs = slotReferences(
            weekByVersion.values().stream().flatMap(List::stream),
            exceptionById.values().stream().flatMap(List::stream));
        List<EffectiveScheduleDayVO> days = businessDays.days(from, to).stream().map(day -> {
            String date = day.date().toString();
            WeekTemplateVersion version =
                relevantVersions.stream().filter(row -> row.getEffectiveFromDate().compareTo(date) <= 0)
                    .findFirst().orElse(null);
            ScheduleException exception = exceptionsByDate.get(date);
            return effectiveDay(
                day,
                version,
                exception,
                version == null ? List.of() : weekByVersion.getOrDefault(version.getId(), List.of()),
                exception == null ? List.of() : exceptionById.getOrDefault(exception.getId(), List.of()),
                refs);
        }).toList();
        ScheduleSettingsVO settings = settingsView(preferences.selectById(1));
        return new EffectiveScheduleVO(days, settings.focusMinutes(), settings.restMinutes(),
            settings.researchAdviceEnabled());
    }

    @Override
    public ExceptionImpact previewExceptions(LocalDate from, Function<LocalDate, Day> resolver) {
        List<ScheduleException> affected = exceptions.selectList(Wrappers.<ScheduleException>query()
            .ge("business_date", from.toString()).orderByAsc("business_date"));
        ArrayList<AffectedScheduleExceptionVO> output = new ArrayList<>();
        ArrayList<ExceptionPreviewFacts> facts = new ArrayList<>();
        Map<Long, List<ScheduleExceptionSlot>> byException = slotsByException(affected);
        LongFunction<ActivityTagRefVO> refs = tagReferences(byException.values().stream()
            .flatMap(List::stream).map(ScheduleExceptionSlot::getActivityTagId).collect(Collectors.toSet()))::get;
        for (ScheduleException exception : affected) {
            LocalDate date = LocalDate.parse(exception.getBusinessDate());
            List<ScheduleExceptionSlot> entries = byException.getOrDefault(exception.getId(), List.of());
            Day proposed = resolver.apply(date);
            ScheduleSlots.Resolution checked = slots.resolveException(entries, proposed, refs);
            facts.add(new ExceptionPreviewFacts(exception.getId(), proposed, revisionSlots(entries)));
            output.add(new AffectedScheduleExceptionVO(date, checked.issues(), exception.getId().toString(),
                checked.issues().isEmpty()));
        }
        return new ExceptionImpact(output, audit.previewBasis("businessDayExceptionImpact", facts));
    }

    /**
     * 计算作息例外影响预览基准所用的标识、拟议业务日与原始时段。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record ExceptionPreviewFacts(long id, Day day, List<ExceptionSlotRevision> slots) {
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
            checkTagReferences(row.getId(), businessDays.currentDate(now));
        }
        long op = audit.operation(operation, false, now);
        row.setDisabledAt(next);
        row.setUpdatedAt(now.toEpochMilli());
        requireUpdated(tags.updateById(row));
        revise(op, TAG, row.getId(), row.getVersion(), fields);
        audit.record(key, operation, false, request, id, 200, TAG, row.getId(), op, now);
        return tagView(row);
    }

    private void checkTagReferences(long id, LocalDate today) {
        int current = countTag(applicable(today), id);
        int pending = countTag(pending(today), id);
        List<LocalDate> dates =
            exceptions.referencedDates(id, today.toString()).stream().map(LocalDate::parse).toList();
        if (current + pending > 0 || !dates.isEmpty()) {
            throw new BusinessException(
                CONFLICT,
                ACTIVITY_TAG_IN_USE,
                "活动标签仍被作息引用",
                problem -> problem.setActivityTagReferences(new ProblemActivityTagReferences(current, pending, dates)));
        }
    }

    private int countTag(WeekTemplateVersion version, long tagId) {
        return version == null ? 0 : Math.toIntExact(weeklySlots.selectCount(Wrappers.<WeekTemplateSlot>query()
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

    private LongFunction<ActivityTagRefVO> slotReferences(Stream<WeekTemplateSlot> week,
        Stream<ScheduleExceptionSlot> exceptions) {
        Set<Long> ids = Stream.concat(week.map(WeekTemplateSlot::getActivityTagId),
            exceptions.map(ScheduleExceptionSlot::getActivityTagId)).collect(Collectors.toSet());
        return tagReferences(ids)::get;
    }

    private static BudgetVO budget(List<EffectiveSlotVO> slots, boolean configured) {
        LinkedHashMap<ActivityTagRefVO, Integer> byTag = new LinkedHashMap<>();
        int occupied = 0;
        int total = 0;
        for (EffectiveSlotVO slot : slots) {
            TimeRange range = slot.timeRange();
            int minutes = Math.toIntExact(Duration.between(range.startAt(), range.endAt()).toMinutes());
            if (slot.fixedOccupied()) {
                occupied += minutes;
            }
            if (slot.allocatable()) {
                total += minutes;
                byTag.merge(slot.activityTag(), minutes, Integer::sum);
            }
        }
        return new BudgetVO(configured ? total : null, byTag.entrySet().stream()
            .map(entry -> new TagMinutesVO(entry.getKey(), entry.getValue())).toList(), occupied);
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

    public SchedulePageVO page(LocalDate selected) {
        LocalDate today = businessDays.today();
        LocalDate date = selected == null ? today : selected;
        WeekTemplateVersion current = applicable(today);
        WeekTemplateVersion pending = pending(today);
        List<ActivityTag> allTags = tags.selectList(Wrappers.<ActivityTag>query().orderByAsc("id"));
        Map<Long, ActivityTagRefVO> refs =
            allTags.stream().collect(Collectors.toMap(ActivityTag::getId, ScheduleServiceImpl::reference));
        WeekTemplateVO example = current == null ? example(allTags, refs::get) : null;
        EffectiveScheduleDayVO selectedDay = effectiveDay(date, refs::get);
        ArrayList<ScheduleExceptionVO> upcoming = new ArrayList<>();
        ArrayList<ScheduleExceptionSummaryVO> expired = new ArrayList<>();
        List<ScheduleException> records =
            exceptions.selectList(Wrappers.<ScheduleException>query().orderByAsc("business_date"));
        Map<Long, List<ScheduleExceptionSlot>> byException = slotsByException(records);
        Set<LocalDate> dates =
            records.stream().map(row -> LocalDate.parse(row.getBusinessDate())).collect(Collectors.toSet());
        Map<LocalDate, Day> intervals = businessDays.days(dates);
        NavigableMap<String, WeekTemplateVersion> templates = new TreeMap<>();
        if (!records.isEmpty()) {
            versions.selectList(Wrappers.<WeekTemplateVersion>query()
                .le("effective_from_date", records.getLast().getBusinessDate()))
                .forEach(version -> templates.put(version.getEffectiveFromDate(), version));
        }
        Map<Long, List<WeekTemplateSlot>> weeks = weekSlotsByVersion(templates.values());
        for (ScheduleException exception : records) {
            Day interval = intervals.get(LocalDate.parse(exception.getBusinessDate()));
            Map.Entry<String, WeekTemplateVersion> version = templates.floorEntry(exception.getBusinessDate());
            List<WeekTemplateSlot> week =
                version == null ? List.of() : weeks.getOrDefault(version.getValue().getId(), List.of());
            List<EffectiveSlotVO> baseline = slots.effectiveTemplate(week, interval, refs::get);
            List<EffectiveSlotVO> entries = slots.resolveException(
                byException.getOrDefault(exception.getId(), List.of()), interval, refs::get).slots();
            ScheduleExceptionVO view = exceptionView(exception, today, entries, baseline);
            if (view.editable()) {
                upcoming.add(view);
            } else {
                expired.add(new ScheduleExceptionSummaryVO(view.exceptionId(), view.businessDate(),
                    view.changedSlotSummary()));
            }
        }
        WeekTemplateVersion editable = pending == null ? current : pending;
        Day day = businessDays.day(date);
        List<ScheduleAction> actions = new ArrayList<>(List.of(ScheduleAction.SAVE_WEEK_TEMPLATE));
        List<ScheduleBlockedActionVO> blocked = new ArrayList<>();
        if (selectedDay.configured() && !date.isBefore(today)) {
            actions.add(ScheduleAction.CREATE_EXCEPTION);
        } else if (!selectedDay.configured()) {
            blocked.add(new ScheduleBlockedActionVO(ScheduleAction.CREATE_EXCEPTION,
                ScheduleBlockReason.SCHEDULE_NOT_CONFIGURED));
        }
        return new SchedulePageVO(
            current != null,
            new DayBoundaryVO(day.boundary(), day.zone().getId()),
            versionView(current, today, current),
            versionView(pending, today, current),
            editable == null ? null : template(versionId(editable), weekSlots(editable), refs::get),
            example,
            current == null && example == null ? "示例所需的内置活动标签不可用" : null,
            selectedDay,
            new ScheduleExceptionsVO(upcoming, expired),
            allTags.stream().map(ScheduleServiceImpl::tagView).toList(),
            settingsView(preferences.selectById(1)),
            repetition.defaults(),
            actions,
            blocked);
    }

    public WeekTemplateVO version(String id) {
        WeekTemplateVersion row = versions.selectById(identifier(id));
        if (row == null) {
            throw notFound("周模板版本不存在");
        }
        List<WeekTemplateSlot> week = weekSlots(row);
        return template(id, week, slotReferences(week.stream(), Stream.empty()));
    }

    public WeekTemplateVersionPageVO versionHistory(String before, Integer limit) {
        LocalDate today = businessDays.today();
        WeekTemplateVersion current = applicable(today);
        WeekTemplateVersion anchor = before == null ? null : versions.selectById(identifier(before));
        if (before != null && anchor == null) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "无效的配置历史游标");
        }
        String upper = anchor == null ? null : anchor.getEffectiveFromDate();
        List<WeekTemplateVersion> page = versions.selectPage(new Page<>(1, limit + 1, false),
            Wrappers.<WeekTemplateVersion>query().lt(upper != null, "effective_from_date", upper)
                .orderByDesc("effective_from_date"))
            .getRecords();
        int total = Math.toIntExact(versions.selectCount(null));
        if (page.isEmpty()) {
            return new WeekTemplateVersionPageVO(List.of(), total, null);
        }
        boolean more = page.size() > limit;
        List<WeekTemplateVersion> visible = more ? page.subList(0, limit) : page;
        Map<Long, List<WeekTemplateSlot>> weeks = weekSlotsByVersion(visible);
        NavigableMap<String, Long> effective = new TreeMap<>();
        visible.forEach(row -> effective.put(row.getEffectiveFromDate(), row.getId()));
        List<ScheduleException> references = exceptions.selectList(Wrappers.<ScheduleException>query()
            .select("business_date").ge("business_date", effective.firstKey())
            .lt(upper != null, "business_date", upper));
        Map<Long, Long> totals = references.stream().collect(Collectors.groupingBy(
            row -> effective.floorEntry(row.getBusinessDate()).getValue(), Collectors.counting()));
        List<WeekTemplateVersionSummaryVO> rows = new ArrayList<>();
        for (WeekTemplateVersion row : visible) {
            List<WeekTemplateSlot> week = weeks.getOrDefault(row.getId(), List.of());
            List<Integer> counts = IntStream.rangeClosed(1, 7)
                .mapToObj(day -> (int)week.stream().filter(slot -> slot.getWeekday() == day).count()).toList();
            List<String> first = weekdaySignature(week, 1);
            boolean same = IntStream.rangeClosed(2, 7).allMatch(day -> first.equals(weekdaySignature(week, day)));
            rows.add(new WeekTemplateVersionSummaryVO(
                versionId(row),
                LocalDate.parse(row.getEffectiveFromDate()),
                versionState(row, today, current),
                counts,
                same,
                Math.toIntExact(totals.getOrDefault(row.getId(), 0L))));
        }
        return new WeekTemplateVersionPageVO(rows, total, more ? rows.getLast().versionId() : null);
    }

    private static List<String> weekdaySignature(List<WeekTemplateSlot> slots, int weekday) {
        return slots.stream().filter(slot -> slot.getWeekday() == weekday)
            .map(slot -> List.of(slot.getStartTime(), slot.getEndTime(), slot.getActivityTagId(),
                Objects.toString(slot.getActivityName(), ""), slot.getFixedOccupied()).toString())
            .toList();
    }

    public WeekTemplatePreviewVO preview(WeekTemplateDraftDTO request) {
        LocalDate today = businessDays.today();
        WeekTemplateVersion current = applicable(today);
        WeekTemplateVersion pending = pending(today);
        validateBase(request, today, current, pending);
        List<WeekTemplateSlot> candidate = draftSlots(request.slots());
        return templatePreview(request, today, current, pending, candidate);
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public Replay<WeekTemplateVersionVO> saveTemplate(String key, SaveWeekTemplateDTO request) {
        LocalDate today = businessDays.today();
        Replay<WeekTemplateVersionVO> replay = audit.replay(
            key,
            SAVE_TEMPLATE,
            false,
            request,
            null,
            saved -> versionView(versions.selectById(saved.resourceId()), today, applicable(today)));
        if (replay != null) {
            return replay;
        }
        WeekTemplateVersion current = applicable(today);
        WeekTemplateVersion pending = pending(today);
        WeekTemplateDraftDTO draft = new WeekTemplateDraftDTO(
            JsonNullable.of(request.baseCurrentVersionId().orElse(null)),
            JsonNullable.of(request.basePendingVersion().orElse(null)),
            JsonNullable.of(request.basePendingVersionId().orElse(null)),
            request.effectiveFromDate(),
            request.slots());
        validateBase(draft, today, current, pending);
        List<WeekTemplateSlot> candidate = draftSlots(draft.slots());
        WeekTemplatePreviewVO preview = templatePreview(draft, today, current, pending, candidate);
        if (!preview.previewBasis().equals(request.previewBasis())) {
            throw new BusinessException(CONFLICT, PREVIEW_OUTDATED, "请重新预览周模板");
        }

        Instant now = clock.instant();
        long op = audit.operation(SAVE_TEMPLATE, false, now);
        int status = pending == null ? 201 : 200;
        WeekTemplateVersion row = pending == null ? new WeekTemplateVersion() : pending;
        row.setEffectiveFromDate(draft.effectiveFromDate().toString());
        row.setUpdatedAt(now.toEpochMilli());
        row.setOperationId(op);
        if (pending == null) {
            row.setCreatedAt(now.toEpochMilli());
            row.setVersion(0L);
            versions.insert(row);
        } else {
            requireUpdated(versions.updateById(row));
            weeklySlots.delete(Wrappers.<WeekTemplateSlot>query()
                .eq("template_version_id", row.getId()));
        }
        for (WeekTemplateSlot slot : candidate) {
            slot.setTemplateVersionId(row.getId());
            weeklySlots.insert(slot);
        }
        audit.record(key, SAVE_TEMPLATE, false, request, null, status, "WEEK_TEMPLATE_VERSION", row.getId(), op, now);
        return new Replay<>(status, versionView(row, today, current));
    }

    private WeekTemplatePreviewVO templatePreview(WeekTemplateDraftDTO request, LocalDate today,
        WeekTemplateVersion current, WeekTemplateVersion pending, List<WeekTemplateSlot> proposed) {
        CoverageVO coverage = slots.coverage(proposed);
        if (!coverage.complete()) {
            throw coverageFailure(coverage.issues());
        }
        List<WeekTemplateSlot> before = weekSlots(pending == null ? current : pending);
        LongFunction<ActivityTagRefVO> refs = tagReferences(Stream.concat(before.stream(), proposed.stream())
            .map(WeekTemplateSlot::getActivityTagId).collect(Collectors.toSet()))::get;
        ArrayList<WeekdayChangeVO> changes = new ArrayList<>();
        ArrayList<WeekdayDateVO> dates = new ArrayList<>();
        ArrayList<BudgetDeltaVO> deltas = new ArrayList<>();
        ArrayList<Integer> totals = new ArrayList<>();
        for (int weekday = 1; weekday <= DAYS_PER_WEEK; weekday++) {
            final int selected = weekday;
            List<WeekTemplateSlot> oldSlots = before.stream().filter(slot -> slot.getWeekday() == selected).toList();
            List<WeekTemplateSlot> newSlots = proposed.stream().filter(slot -> slot.getWeekday() == selected).toList();
            List<WeekTemplateSlotVO> oldViews = oldSlots.stream()
                .map(slot -> ScheduleSlots.templateSlot(slot, refs.apply(slot.getActivityTagId()))).toList();
            List<WeekTemplateSlotVO> newViews = newSlots.stream()
                .map(slot -> ScheduleSlots.templateSlot(slot, refs.apply(slot.getActivityTagId()))).toList();
            if (!oldViews.equals(newViews)) {
                changes.add(new WeekdayChangeVO(weekday, oldViews, newViews));
                LocalDate first = request.effectiveFromDate();
                dates.add(new WeekdayDateVO(weekday, first.plusDays(
                    Math.floorMod(weekday - first.getDayOfWeek().getValue(), 7))));
            }
            LinkedHashMap<ActivityTagRefVO, Integer> minutes = new LinkedHashMap<>();
            accumulateBudget(oldSlots, refs, minutes, -1);
            accumulateBudget(newSlots, refs, minutes, 1);
            totals.add(minutes.values().stream().mapToInt(Integer::intValue).sum());
            for (Map.Entry<ActivityTagRefVO, Integer> entry : minutes.entrySet()) {
                if (entry.getValue() != 0) {
                    deltas.add(new BudgetDeltaVO(weekday, entry.getKey(), entry.getValue()));
                }
            }
        }
        String basis = audit.previewBasis(SAVE_TEMPLATE, List.of(
            request,
            today,
            changes,
            dates,
            deltas,
            totals,
            coverage));
        return new WeekTemplatePreviewVO(
            basis,
            request.effectiveFromDate(),
            changes,
            dates,
            deltas,
            totals,
            coverage);
    }

    private static void accumulateBudget(List<WeekTemplateSlot> slots, LongFunction<ActivityTagRefVO> refs,
        Map<ActivityTagRefVO, Integer> minutes, int sign) {
        for (WeekTemplateSlot slot : slots) {
            ActivityTagRefVO tag = refs.apply(slot.getActivityTagId());
            if (ScheduleSlots.allocatable(tag, slot.getFixedOccupied())) {
                minutes.merge(tag, sign * ScheduleSlots.duration(slot), Integer::sum);
            }
        }
    }

    private static void validateBase(WeekTemplateDraftDTO request, LocalDate today,
        WeekTemplateVersion current, WeekTemplateVersion pending) {
        if (request.baseCurrentVersionId().isUndefined() || request.basePendingVersionId().isUndefined()
            || request.basePendingVersion().isUndefined()) {
            throw new BusinessException(BAD_REQUEST, VALIDATION_FAILED, "必须提供周模板编辑基准");
        }
        Long pendingVersion = pending == null ? null : pending.getVersion();
        if (ObjectUtil.notEqual(request.baseCurrentVersionId().orElse(null), versionId(current))
            || ObjectUtil.notEqual(request.basePendingVersionId().orElse(null), versionId(pending))
            || ObjectUtil.notEqual(request.basePendingVersion().orElse(null), pendingVersion)) {
            throw new BusinessException(CONFLICT, WEEK_TEMPLATE_CHANGED, "周模板编辑基准已变化",
                problem -> problem.setWeekTemplateChanged(new ProblemWeekTemplateChanged(
                    versionId(current),
                    versionId(pending),
                    pendingVersion)));
        }
        if (request.effectiveFromDate().isBefore(today.plusDays(1))) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "周模板只能从下一业务日期起生效");
        }
    }

    private List<WeekTemplateSlot> draftSlots(List<WeekTemplateSlotDTO> request) {
        Set<Long> active = activeTags(request.stream().map(WeekTemplateSlotDTO::activityTagId).toList());
        return request.stream().map(input -> {
            long id = activeTag(input.activityTagId(), active);
            return weekSlot(
                input.weekday(),
                input.start(),
                input.end(),
                id,
                input.activityName().orElse(null),
                input.fixedOccupied());
        }).sorted(Comparator.comparing(WeekTemplateSlot::getWeekday).thenComparing(WeekTemplateSlot::getStartTime))
            .toList();
    }

    private static WeekTemplateSlot weekSlot(int weekday, String start, String end, long tag, String name,
        boolean fixed) {
        WeekTemplateSlot row = new WeekTemplateSlot();
        row.setWeekday(weekday);
        row.setStartTime(start);
        row.setEndTime(end);
        row.setActivityTagId(tag);
        row.setActivityName(name);
        row.setFixedOccupied(fixed);
        return row;
    }

    private WeekTemplateVO example(List<ActivityTag> records, LongFunction<ActivityTagRefVO> refs) {
        Map<String, Long> builtins = records.stream()
            .filter(tag -> tag.getDisabledAt() == null && tag.getBuiltinCode() != null)
            .collect(
                Collectors.toMap(tag -> tag.getBuiltinCode().toUpperCase(java.util.Locale.ROOT), ActivityTag::getId));
        Long sleep = builtins.get("SLEEP");
        Long meal = builtins.get("MEAL");
        Long free = builtins.get("FREE");
        if (sleep == null || meal == null || free == null) {
            return null;
        }
        ArrayList<WeekTemplateSlot> example = new ArrayList<>();
        for (int weekday = 1; weekday <= DAYS_PER_WEEK; weekday++) {
            example.add(weekSlot(weekday, "07:00", "08:00", meal, null, true));
            example.add(weekSlot(weekday, "08:00", "12:00", free, null, false));
            example.add(weekSlot(weekday, "12:00", "13:00", meal, null, true));
            example.add(weekSlot(weekday, "13:00", "18:00", free, null, false));
            example.add(weekSlot(weekday, "18:00", "19:00", meal, null, true));
            example.add(weekSlot(weekday, "19:00", "23:00", free, null, false));
            example.add(weekSlot(weekday, "23:00", "07:00", sleep, null, true));
        }
        return template(null, example, refs);
    }

    private WeekTemplateVO template(String id, List<WeekTemplateSlot> entries, LongFunction<ActivityTagRefVO> refs) {
        return new WeekTemplateVO(
            id,
            entries.stream().map(slot -> ScheduleSlots.templateSlot(slot, refs.apply(slot.getActivityTagId())))
                .toList(),
            slots.coverage(entries));
    }

    private List<WeekTemplateSlot> weekSlots(WeekTemplateVersion version) {
        return version == null ? List.of() : weeklySlots.selectList(Wrappers.<WeekTemplateSlot>query()
            .eq("template_version_id", version.getId())
            .orderByAsc("weekday", "start_time"));
    }

    private WeekTemplateVersion applicable(LocalDate date) {
        return versions.selectOne(Wrappers.<WeekTemplateVersion>query()
            .le("effective_from_date", date.toString())
            .orderByDesc("effective_from_date").last("LIMIT 1"));
    }

    private WeekTemplateVersion pending(LocalDate today) {
        return versions.selectOne(Wrappers.<WeekTemplateVersion>query()
            .gt("effective_from_date", today.toString())
            .orderByAsc("effective_from_date").last("LIMIT 1"));
    }

    private static String versionId(WeekTemplateVersion version) {
        return version == null ? null : version.getId().toString();
    }

    private static WeekTemplateVersionVO versionView(WeekTemplateVersion row, LocalDate today,
        WeekTemplateVersion current) {
        return row == null ? null : new WeekTemplateVersionVO(
            versionId(row),
            row.getVersion(),
            LocalDate.parse(row.getEffectiveFromDate()),
            versionState(row, today, current),
            offset(row.getUpdatedAt()));
    }

    private static WeekTemplateVersionState versionState(WeekTemplateVersion row, LocalDate today,
        WeekTemplateVersion current) {
        if (row.getEffectiveFromDate().compareTo(today.toString()) > 0) {
            return WeekTemplateVersionState.PENDING;
        }
        return row.getId().equals(current == null ? null : current.getId())
            ? WeekTemplateVersionState.CURRENT : WeekTemplateVersionState.PAST;
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO createException(String key, CreateScheduleExceptionDTO request) {
        String operation = "createScheduleException";
        LocalDate today = businessDays.today();
        Replay<ScheduleExceptionVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            null,
            saved -> exceptionView(requireException(saved.resourceId()), today));
        if (replay != null) {
            return replay.body();
        }
        LocalDate date = request.businessDate();
        checkExceptionDate(date, today);
        WeekTemplateVersion template = applicable(date);
        if (template == null) {
            throw new BusinessException(CONFLICT, SCHEDULE_NOT_CONFIGURED, "该业务日期的周模板尚未配置");
        }
        ScheduleException existing = exceptionAt(date);
        if (existing != null) {
            throw new BusinessException(CONFLICT, SCHEDULE_EXCEPTION_EXISTS, "该业务日期已有作息例外",
                problem -> problem.setExistingScheduleExceptionId(existing.getId().toString()));
        }
        List<ScheduleExceptionSlot> draft = exceptionDraft(request.slots());
        List<WeekTemplateSlot> week = weekSlots(template);
        LongFunction<ActivityTagRefVO> refs = slotReferences(week.stream(), draft.stream());
        Day day = businessDays.day(date);
        ScheduleSlots.Resolution resolved = validateException(draft, day, refs);
        Instant now = clock.instant();
        ScheduleException row = new ScheduleException();
        row.setBusinessDate(date.toString());
        row.setVersion(0L);
        row.setCreatedAt(now.toEpochMilli());
        row.setUpdatedAt(now.toEpochMilli());
        exceptions.insert(row);
        replaceExceptionSlots(row.getId(), draft);
        long op = audit.operation(operation, false, now);
        audit.revision(op, EXCEPTION, row.getId(), 0, "businessDate", null, date);
        audit.revision(op, EXCEPTION, row.getId(), 0, "slots", null, slotHistory(resolved.slots()));
        audit.record(key, operation, false, request, null, 201, EXCEPTION, row.getId(), op, now);
        return exceptionView(row, today, resolved.slots(), slots.effectiveTemplate(week, day, refs));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public ScheduleExceptionVO updateException(String id, String key, UpdateScheduleExceptionDTO request) {
        String operation = "updateScheduleException";
        LocalDate today = businessDays.today();
        Replay<ScheduleExceptionVO> replay = audit.replay(
            key,
            operation,
            false,
            request,
            id,
            saved -> exceptionView(requireException(saved.resourceId()), today));
        if (replay != null) {
            return replay.body();
        }
        ScheduleException row = requireException(identifier(id));
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        checkExceptionDate(date, today);
        Day day = businessDays.day(date);
        List<ScheduleExceptionSlot> before = storedExceptionSlots(row);
        List<ScheduleExceptionSlot> draft = exceptionDraft(request.slots());
        List<WeekTemplateSlot> week = weekSlots(applicable(date));
        LongFunction<ActivityTagRefVO> refs =
            slotReferences(week.stream(), Stream.concat(before.stream(), draft.stream()));
        ScheduleSlots.Resolution resolved = validateException(draft, day, refs);
        List<EffectiveSlotVO> currentSlots = validateException(before, day, refs).slots();
        checkExceptionVersion(row, request.baseVersion(), currentSlots, resolved.slots(),
            VersionConflict.OperationEnum.MODIFY);
        List<ExceptionSlotRevision> previous = revisionSlots(before);
        List<ExceptionSlotRevision> next = revisionSlots(draft);
        Instant now = clock.instant();
        long op = audit.operation(operation, false, now);
        if (!previous.equals(next)) {
            row.setUpdatedAt(now.toEpochMilli());
            requireUpdated(exceptions.updateById(row));
            replaceExceptionSlots(row.getId(), draft);
            audit.revision(op, EXCEPTION, row.getId(), row.getVersion(), "slots",
                slotHistory(currentSlots), slotHistory(resolved.slots()));
        }
        audit.record(key, operation, false, request, id, 200, EXCEPTION, row.getId(), op, now);
        return exceptionView(row, today, resolved.slots(), slots.effectiveTemplate(week, day, refs));
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public void deleteException(String id, String key, Long baseVersion) {
        String operation = "deleteScheduleException";
        if (audit.replay(key, operation, false, baseVersion, id, saved -> null) != null) {
            return;
        }
        ScheduleException row = requireException(identifier(id));
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        checkExceptionDate(date, businessDays.today());
        List<ScheduleExceptionSlot> before = storedExceptionSlots(row);
        ScheduleSlots.Resolution resolved = validateException(before, businessDays.day(date),
            slotReferences(Stream.empty(), before.stream()));
        checkExceptionVersion(row, baseVersion, resolved.slots(), null, VersionConflict.OperationEnum.DELETE);
        Instant now = clock.instant();
        long op = audit.operation(operation, false, now);
        audit.revision(op, EXCEPTION, row.getId(), row.getVersion() + 1, "slots", slotHistory(resolved.slots()), null);
        replaceExceptionSlots(row.getId(), List.of());
        requireUpdated(exceptions.delete(Wrappers.<ScheduleException>query()
            .eq("id", row.getId()).eq("version", row.getVersion())));
        audit.record(key, operation, false, baseVersion, id, 200, EXCEPTION, row.getId(), op, now);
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

    private void replaceExceptionSlots(long id, List<ScheduleExceptionSlot> replacement) {
        exceptionSlots.delete(Wrappers.<ScheduleExceptionSlot>query()
            .eq("schedule_exception_id", id));
        for (ScheduleExceptionSlot slot : replacement) {
            slot.setScheduleExceptionId(id);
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
                issue.kind() == BusinessDayExceptionIssueKind.OVERLAP ? CoverageIssueKind.OVERLAP
                    : CoverageIssueKind.GAP,
                Objects.toString(issue.start(), day.start().atZone(day.zone()).toLocalDateTime().toString()),
                Objects.toString(issue.end(), day.end().atZone(day.zone()).toLocalDateTime().toString()),
                null,
                day.date())).toList();
            throw coverageFailure(diagnostics);
        }
        return checked;
    }

    private static BusinessException coverageFailure(List<CoverageIssueVO> issues) {
        return new BusinessException(UNPROCESSABLE_CONTENT, SCHEDULE_COVERAGE_INVALID, "作息时段须连续覆盖全天",
            problem -> problem.setCoverageIssues(issues));
    }

    private static void checkExceptionDate(LocalDate date, LocalDate today) {
        if (date.isBefore(today)) {
            throw new BusinessException(UNPROCESSABLE_CONTENT, DATE_NOT_OPEN, "已过业务日期的例外不可修改");
        }
    }

    private ScheduleException exceptionAt(LocalDate date) {
        return exceptions.selectOne(Wrappers.<ScheduleException>query().eq("business_date", date.toString()));
    }

    private ScheduleException requireException(long id) {
        ScheduleException row = exceptions.selectById(id);
        if (row == null) {
            throw notFound("作息例外不存在");
        }
        return row;
    }

    private Map<Long, List<WeekTemplateSlot>> weekSlotsByVersion(Collection<WeekTemplateVersion> versions) {
        if (versions.isEmpty()) {
            return Map.of();
        }
        return weeklySlots.selectList(Wrappers.<WeekTemplateSlot>query()
            .in("template_version_id", versions.stream().map(WeekTemplateVersion::getId).toList())
            .orderByAsc("weekday", "start_time")).stream()
            .collect(Collectors.groupingBy(WeekTemplateSlot::getTemplateVersionId));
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
            .eq("schedule_exception_id", row.getId()).orderByAsc("id"));
    }

    private ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today) {
        LocalDate date = LocalDate.parse(row.getBusinessDate());
        Day day = businessDays.day(date);
        List<WeekTemplateSlot> week = weekSlots(applicable(date));
        List<ScheduleExceptionSlot> overrides = storedExceptionSlots(row);
        LongFunction<ActivityTagRefVO> refs = slotReferences(week.stream(), overrides.stream());
        return exceptionView(row, today, slots.resolveException(overrides, day, refs).slots(),
            slots.effectiveTemplate(week, day, refs));
    }

    private static ScheduleExceptionVO exceptionView(ScheduleException row, LocalDate today,
        List<EffectiveSlotVO> entries, List<EffectiveSlotVO> baseline) {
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
