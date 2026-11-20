package com.planloom.schedule.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.generated.model.*;
import com.planloom.settings.model.vo.AffectedScheduleExceptionVO;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

public interface ScheduleService {
    public void initializeDefaults(long operationId, Instant now);
    public EffectiveScheduleDayVO effectiveDay(LocalDate date);
    public ActivityTagVO tag(String id);
    public Map<Long, ActivityTagVO> tags(Set<Long> ids);
    public Map<Long, ActivityTagRefVO> tagReferences(Set<Long> ids);

    public ActivityTagRefVO tagRef(String id);
    public record ExceptionImpact(List<AffectedScheduleExceptionVO> exceptions, String basis) {}

    public ExceptionImpact previewExceptions(LocalDate from, Function<LocalDate, Day> resolver);

    public SchedulePageVO page(LocalDate date);
    public EffectiveScheduleVO effective(LocalDate from, LocalDate to);
    public WeekTemplateVersionPageVO versionHistory(String before, Integer limit);
    public WeekTemplateVO version(String id);
    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled);
    public WeekTemplatePreviewVO preview(WeekTemplateDraftDTO request);
    public Replay<WeekTemplateVersionVO> saveTemplate(String key, SaveWeekTemplateDTO request);
    public Replay<ActivityTagVO> createTag(String key, CreateActivityTagDTO request);
    public ActivityTagVO updateTag(String id, String key, UpdateActivityTagDTO request);
    public ActivityTagVO setTagEnabled(String id, String key, VersionedActionDTO request, boolean enabled);
    public ScheduleSettingsVO updateSettings(String key, UpdateScheduleSettingsDTO request);
    public ScheduleExceptionVO createException(String key, CreateScheduleExceptionDTO request);
    public ScheduleExceptionVO updateException(String id, String key, UpdateScheduleExceptionDTO request);
    public void deleteException(String id, String key, Long baseVersion);
}
