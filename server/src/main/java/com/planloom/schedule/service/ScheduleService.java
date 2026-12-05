package com.planloom.schedule.service;

import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagRefVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleDayVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVO;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

public interface ScheduleService {

    public EffectiveScheduleDayVO effectiveDay(LocalDate date);

    public ScheduleExceptionVO dayException(LocalDate date, Instant now);

    public ScheduleSettingsVO focusSettings();

    public List<LocalDate> invalidExceptionDates(LocalDate from, Function<LocalDate, Day> resolveDay);

    public ActivityTagVO tag(String id);

    public Map<Long, ActivityTagVO> tags(Set<Long> ids);

    public Map<Long, ActivityTagRefVO> tagReferences(Set<Long> ids);

    public ActivityTagRefVO tagRef(String id);

    public SchedulePageVO page();

    public EffectiveScheduleVO effective(LocalDate from, LocalDate to);

    public ActivityTagListVO listTags(ActivityTagCategory category, boolean includeDisabled);

    public ScheduleTemplateVO saveTemplate(SaveScheduleTemplateDTO request);

    public ActivityTagVO createTag(CreateActivityTagDTO request);

    public ActivityTagVO updateTag(String id, UpdateActivityTagDTO request);

    public ActivityTagVO setTagEnabled(String id, boolean enabled);

    public ScheduleSettingsVO updateSettings(UpdateScheduleSettingsDTO request);

    public ScheduleExceptionVO createException(CreateScheduleExceptionDTO request);

    public ScheduleExceptionVO updateException(String id, UpdateScheduleExceptionDTO request);

    public void deleteException(String id);
}
