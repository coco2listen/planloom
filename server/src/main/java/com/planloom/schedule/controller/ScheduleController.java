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
import io.swagger.v3.oas.annotations.Operation;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ScheduleController {
    private final HttpServletResponse response;
    private final ScheduleService schedule;

    @Operation(
        summary = "读取作息页聚合数据",
        description = "Schedule page aggregate for one selected business date (default today). Never writes or "
            + "pins business days.")
    @GetMapping("/schedule")
    public Result<SchedulePageVO> getSchedulePage(
        @Valid @RequestParam(value = "date",
            required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate date) {

        return Result.success(schedule.page(date));
    }

    @McpTool("get_effective_schedule")
    @Operation(
        summary = "读取有效作息、可分配预算与当前作息设置",
        description = "Effective schedule and allocatable budget per business date, inclusive from..to, at most"
            + " 31 business dates (e.g. 11-01..12-01). Missing bound, bad format, from after to or a "
            + "longer range is 400. Unpinned dates use the configuration history without writing (ADR "
            + "0001). Return the current global schedule settings once, from the same read snapshot as "
            + "the requested days. The requested dates, including past dates and days without a "
            + "configured schedule, do not change which settings are returned.")
    @GetMapping("/schedule/effective")
    public Result<EffectiveScheduleVO> getEffectiveSchedule(
        @NotNull @Valid @RequestParam(value = "from",
            required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @NotNull @Valid @RequestParam(value = "to",
            required = true) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {

        return Result.success(schedule.effective(from, to));
    }

    @Operation(
        summary = "读取作息配置历史",
        description = "Week template versions, pending first, then newest effective first.")
    @GetMapping("/schedule/versions")
    public Result<WeekTemplateVersionPageVO> listScheduleVersions(
        @Valid @RequestParam(value = "before", required = false) @Nullable String before,
        @Min(value = 1) @Max(value = 50) @Valid @RequestParam(value = "limit", required = false,
            defaultValue = "20") Integer limit) {

        return Result.success(schedule.versionHistory(before, limit));
    }

    @Operation(summary = "读取一个周模板版本", description = "Read-only snapshot of one version.")
    @GetMapping("/schedule/versions/{versionId}")
    public Result<WeekTemplateVO> getScheduleVersion(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("versionId") String id) {

        return Result.success(schedule.version(id));
    }

    @McpTool("list_activity_tags")
    @Operation(summary = "读取活动标签", description = "Built-in tags first. includeDisabled defaults to false.")
    @GetMapping("/activity-tags")
    public Result<ActivityTagListVO> listActivityTags(
        @Valid @RequestParam(value = "category", required = false) @Nullable ActivityTagCategory category,
        @Valid @RequestParam(value = "includeDisabled", required = false,
            defaultValue = "false") Boolean includeDisabled) {

        return Result.success(schedule.listTags(category, Boolean.TRUE.equals(includeDisabled)));
    }

    @Operation(
        summary = "预览周模板修改",
        description = "Web-only effect preview: changes per weekday, first effective dates and budget deltas; "
            + "returns previewBasis.")
    @PostMapping("/schedule/week-template/preview")
    public Result<WeekTemplatePreviewVO> previewWeekTemplate(
        @Valid @RequestBody WeekTemplateDraftDTO request) {

        return Result.success(schedule.preview(request));
    }

    @Operation(
        summary = "保存周模板",
        description = "Creates the pending version (201) or modifies the existing pending one (200); at most "
            + "one pending version, effective versions are never modified. Checks the editing base, the"
            + " pending count, the effective state and the coverage in the same write transaction "
            + "(ticket 50 Q2, Q3).")
    @PutMapping("/schedule/week-template")
    public Result<WeekTemplateVersionVO> saveWeekTemplate(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody SaveWeekTemplateDTO request) {

        AuditService.Replay<WeekTemplateVersionVO> result = schedule.saveTemplate(key, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    @Operation(summary = "新建活动标签", description = "Custom tags only; the category is fixed after creation.")
    @PostMapping("/activity-tags")
    public Result<ActivityTagVO> createActivityTag(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateActivityTagDTO request) {

        AuditService.Replay<ActivityTagVO> result = schedule.createTag(key, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    @Operation(summary = "修改活动标签", description = "Name and color of custom tags; includeInPlan of LIFE tags.")
    @PatchMapping("/activity-tags/{tagId}")
    public Result<ActivityTagVO> updateActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateActivityTagDTO request) {

        return Result.success(schedule.updateTag(id, key, request));
    }

    @Operation(
        summary = "停用活动标签",
        description = "Checks references in the same write transaction: the current week template, the pending "
            + "version and today-or-future exceptions block it (409 ACTIVITY_TAG_IN_USE with the typed "
            + "list). History, past configuration and plans never block.")
    @PostMapping("/activity-tags/{tagId}/disable")
    public Result<ActivityTagVO> disableActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(schedule.setTagEnabled(id, key, request, false));
    }

    @Operation(
        summary = "恢复启用活动标签",
        description = "Restores the same id, name and category (ticket 50 Q7); an enabled tag with the same "
            + "name is 409, never merged or renamed.")
    @PostMapping("/activity-tags/{tagId}/enable")
    public Result<ActivityTagVO> enableActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody VersionedActionDTO request) {

        return Result.success(schedule.setTagEnabled(id, key, request, true));
    }

    @Operation(
        summary = "修改作息设置",
        description = "Focus and rest minutes and the research advice switch; effective immediately, conflicts "
            + "re-judged when read (06 Q15.5).")
    @PatchMapping("/schedule/settings")
    public Result<ScheduleSettingsVO> updateScheduleSettings(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateScheduleSettingsDTO request) {

        return Result.success(schedule.updateSettings(key, request));
    }

    @Operation(
        summary = "新建作息例外",
        description = "Whole-day replacement for today or a future date, effective immediately; does not pin "
            + "the business day. Prefill from getEffectiveSchedule.")
    @PostMapping("/schedule/exceptions")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ScheduleExceptionVO> createScheduleException(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateScheduleExceptionDTO request) {

        return Result.success(schedule.createException(key, request));
    }

    @Operation(summary = "修改作息例外", description = "Replaces all slots; today and future dates only.")
    @PutMapping("/schedule/exceptions/{exceptionId}")
    public Result<ScheduleExceptionVO> updateScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateScheduleExceptionDTO request) {

        return Result.success(schedule.updateException(id, key, request));
    }

    @Operation(
        summary = "删除作息例外",
        description = "The date returns to the week template; today and future dates only. Not a permanent "
            + "deletion of business history (schema.md 4.8).")
    @DeleteMapping("/schedule/exceptions/{exceptionId}")
    public Result<Void> deleteScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
        @NotNull @Min(value = 0L) @Valid @RequestParam(value = "baseVersion", required = true) Long baseVersion,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key) {

        schedule.deleteException(id, key, baseVersion);
        return Result.success(null);
    }
}
