package com.planloom.schedule.controller;

import com.planloom.audit.service.AuditService;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.SaveWeekTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.dto.WeekTemplateDraftDTO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.WeekTemplatePreviewVO;
import com.planloom.schedule.model.vo.WeekTemplateVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionPageVO;
import com.planloom.schedule.model.vo.WeekTemplateVersionVO;
import com.planloom.schedule.service.ScheduleService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class ScheduleController {
    private final HttpServletResponse response;
    private final ScheduleService schedule;

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/schedule",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<SchedulePageVO> getSchedulePage(
            @Valid @RequestParam(value = "date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate date) {
        return Result.success(schedule.page(date));
    }

    @McpTool("get_effective_schedule")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/schedule/effective",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<EffectiveScheduleVO> getEffectiveSchedule(
            @NotNull @Valid @RequestParam(value = "from", required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @NotNull @Valid @RequestParam(value = "to", required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return Result.success(schedule.effective(from, to));
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/schedule/versions",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<WeekTemplateVersionPageVO> listScheduleVersions(
            @Valid @RequestParam(value = "before", required = false) @Nullable String before,
            @Min(value = 1) @Max(value = 50) @Valid @RequestParam(value = "limit", required = false, defaultValue = "20") Integer limit) {
        return Result.success(schedule.versionHistory(before, limit));
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/schedule/versions/{versionId}",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<WeekTemplateVO> getScheduleVersion(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("versionId") String id) {
        return Result.success(schedule.version(id));
    }

    @McpTool("list_activity_tags")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/activity-tags",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<ActivityTagListVO> listActivityTags(
            @Valid @RequestParam(value = "category", required = false) @Nullable ActivityTagCategory category,
            @Valid @RequestParam(value = "includeDisabled", required = false, defaultValue = "false") Boolean includeDisabled) {
        return Result.success(schedule.listTags(category, Boolean.TRUE.equals(includeDisabled)));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/schedule/week-template/preview",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<WeekTemplatePreviewVO> previewWeekTemplate(
            @Valid @RequestBody WeekTemplateDraftDTO request) {
        return Result.success(schedule.preview(request));
    }

    @RequestMapping(
        method = RequestMethod.PUT,
        value = "/api/schedule/week-template",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<WeekTemplateVersionVO> saveWeekTemplate(
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody SaveWeekTemplateDTO request) {
        AuditService.Replay<WeekTemplateVersionVO> result = schedule.saveTemplate(key, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/activity-tags",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ActivityTagVO> createActivityTag(
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreateActivityTagDTO request) {
        AuditService.Replay<ActivityTagVO> result = schedule.createTag(key, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/activity-tags/{tagId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ActivityTagVO> updateActivityTag(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateActivityTagDTO request) {
        return Result.success(schedule.updateTag(id, key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/activity-tags/{tagId}/disable",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ActivityTagVO> disableActivityTag(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(schedule.setTagEnabled(id, key, request, false));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/activity-tags/{tagId}/enable",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ActivityTagVO> enableActivityTag(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody VersionedActionDTO request) {
        return Result.success(schedule.setTagEnabled(id, key, request, true));
    }

    @RequestMapping(
        method = RequestMethod.PATCH,
        value = "/api/schedule/settings",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ScheduleSettingsVO> updateScheduleSettings(
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateScheduleSettingsDTO request) {
        return Result.success(schedule.updateSettings(key, request));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/schedule/exceptions",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ScheduleExceptionVO> createScheduleException(
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody CreateScheduleExceptionDTO request) {
        return Result.success(schedule.createException(key, request));
    }

    @RequestMapping(
        method = RequestMethod.PUT,
        value = "/api/schedule/exceptions/{exceptionId}",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<ScheduleExceptionVO> updateScheduleException(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
            @Valid @RequestBody UpdateScheduleExceptionDTO request) {
        return Result.success(schedule.updateException(id, key, request));
    }

    @RequestMapping(
        method = RequestMethod.DELETE,
        value = "/api/schedule/exceptions/{exceptionId}",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<Void> deleteScheduleException(
            @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
            @NotNull @Min(value = 0L) @Valid @RequestParam(value = "baseVersion", required = true) Long baseVersion,
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key) {
        schedule.deleteException(id, key, baseVersion);
        return Result.success(null);
    }
}
