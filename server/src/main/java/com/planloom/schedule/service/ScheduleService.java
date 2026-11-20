package com.planloom.schedule.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.generated.model.*;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

public interface ScheduleService {
    void initializeDefaults(long operationId, Instant now);
    EffectiveScheduleDayVO effectiveDay(LocalDate date);
    ActivityTagVO tag(String id);
    Map<Long, ActivityTagVO> tags(Set<Long> ids);
    ActivityTagRefVO tagRef(String id);
    record ExceptionImpact(List<AffectedScheduleExceptionVO> exceptions, String basis) {}

    ExceptionImpact previewExceptions(LocalDate from, Function<LocalDate, Day> resolver);

    SchedulePageVO page(LocalDate date);
    EffectiveScheduleVO effective(LocalDate from, LocalDate to);
    WeekTemplateVersionPageVO versionHistory(String before, Integer limit);
    WeekTemplateVO version(String id);
    ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled);
    WeekTemplatePreviewVO preview(WeekTemplateDraftDTO request);
    Replay<WeekTemplateVersionVO> saveTemplate(String key, SaveWeekTemplateDTO request);
    Replay<ActivityTagVO> createTag(String key, CreateActivityTagDTO request);
    ActivityTagVO updateTag(String id, String key, UpdateActivityTagDTO request);
    ActivityTagVO setTagEnabled(String id, String key, VersionedActionDTO request, boolean enabled);
    ScheduleSettingsVO updateSettings(String key, UpdateScheduleSettingsDTO request);
    ScheduleExceptionVO createException(String key, CreateScheduleExceptionDTO request);
    ScheduleExceptionVO updateException(String id, String key, UpdateScheduleExceptionDTO request);
    void deleteException(String id, String key, Long baseVersion);
}
