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

/**
 * 绑定作息相关 HTTP 请求并返回有效作息、配置历史与写入结果。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class ScheduleController {
    private final HttpServletResponse response;
    private final ScheduleService schedule;

    /**
     * 读取作息页聚合数据，供选定业务日期的页面展示。
     *
     * @param date 选定业务日期，省略时使用当前业务日期
     * @return 包含周模板、有效作息、例外、标签和设置的成功响应
     */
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

    /**
     * 读取给定区间逐日适用的作息、预算以及当前全局作息设置。
     *
     * @param from 首个业务日期，含当日
     * @param to 最后一个业务日期，含当日
     * @return 包含有效作息及当前设置的成功响应
     * @throws com.planloom.common.exception.BusinessException 日期倒序或区间超过 31 个业务日期时
     */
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

    /**
     * 按生效业务日期从新到旧分页读取周模板版本摘要。
     *
     * @param before 上一页末尾的周模板版本标识，省略时读取第一页
     * @param limit 每页条数，默认 20，取值 1 至 50
     * @return 包含版本摘要、总数及下一页游标的成功响应
     * @throws com.planloom.common.exception.BusinessException 游标无效或版本不存在时
     */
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

    /**
     * 按标识查看一个周模板版本及其时段。
     *
     * @param id 周模板版本标识
     * @return 包含周模板快照的成功响应
     * @throws com.planloom.common.exception.BusinessException 标识超出范围或版本不存在时
     */
    @Operation(summary = "读取一个周模板版本", description = "Read-only snapshot of one version.")
    @GetMapping("/schedule/versions/{versionId}")
    public Result<WeekTemplateVO> getScheduleVersion(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("versionId") String id) {

        return Result.success(schedule.version(id));
    }

    /**
     * 按类别和启停条件列出活动标签，内置标签优先展示。
     *
     * @param category 活动标签类别，省略时查询全部类别
     * @param includeDisabled 是否包含已停用标签，默认不包含
     * @return 包含标签列表及总数的成功响应
     */
    @McpTool("list_activity_tags")
    @Operation(summary = "读取活动标签", description = "Built-in tags first. includeDisabled defaults to false.")
    @GetMapping("/activity-tags")
    public Result<ActivityTagListVO> listActivityTags(
        @Valid @RequestParam(value = "category", required = false) @Nullable ActivityTagCategory category,
        @Valid @RequestParam(value = "includeDisabled", required = false,
            defaultValue = "false") Boolean includeDisabled) {

        return Result.success(schedule.listTags(category, Boolean.TRUE.equals(includeDisabled)));
    }

    /**
     * 计算周模板修改对各星期时段、生效日期及可分配预算的影响。
     *
     * @param request 候选模板、生效日期及编辑基准
     * @return 包含周模板变更预览和预览基准的成功响应
     * @throws com.planloom.common.exception.BusinessException 编辑基准无效、生效日期不可用、活动标签不可用或时段覆盖不完整时
     */
    @Operation(
        summary = "预览周模板修改",
        description = "Web-only effect preview: changes per weekday, first effective dates and budget deltas; "
            + "returns previewBasis.")
    @PostMapping("/schedule/week-template/preview")
    public Result<WeekTemplatePreviewVO> previewWeekTemplate(
        @Valid @RequestBody WeekTemplateDraftDTO request) {

        return Result.success(schedule.preview(request));
    }

    /**
     * 保存待生效周模板。新建返回 201，更新已有版本返回 200。
     *
     * @param key 请求头中的幂等键
     * @param request 待保存的周模板及本次编辑和预览基准
     * @return 包含待生效周模板版本的成功响应
     * @throws com.planloom.common.exception.BusinessException 幂等请求冲突、编辑基准或预览过期、生效日期或时段校验失败时
     */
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

    /**
     * 新建自定义活动标签，其类别由创建请求确定。
     *
     * @param key 请求头中的幂等键
     * @param request 名称、类别、颜色及纳入计划设置
     * @return 包含活动标签详情的创建成功响应
     * @throws com.planloom.common.exception.BusinessException 名称无效、已存在同名启用标签、类别与设置不符或幂等请求冲突时
     */
    @Operation(summary = "新建活动标签", description = "Custom tags only; the category is fixed after creation.")
    @PostMapping("/activity-tags")
    public Result<ActivityTagVO> createActivityTag(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody CreateActivityTagDTO request) {

        AuditService.Replay<ActivityTagVO> result = schedule.createTag(key, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    /**
     * 局部修改活动标签的可编辑属性，省略的字段保留原值。
     *
     * @param id 活动标签标识
     * @param key 请求头中的幂等键
     * @param request 编辑版本及待修改字段
     * @return 包含更新后活动标签详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 标签不存在、字段无效或锁定、名称、版本或幂等请求冲突时
     */
    @Operation(summary = "修改活动标签", description = "Name and color of custom tags; includeInPlan of LIFE tags.")
    @PatchMapping("/activity-tags/{tagId}")
    public Result<ActivityTagVO> updateActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateActivityTagDTO request) {

        return Result.success(schedule.updateTag(id, key, request));
    }

    /**
     * 停用活动标签，检查当前或待生效周模板及当前或未来作息例外中的引用。
     *
     * @param id 活动标签标识
     * @param key 请求头中的幂等键
     * @param request 本次停用操作的编辑版本
     * @return 包含已停用活动标签详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 标签不存在、仍被作息引用，或状态、版本、幂等请求冲突时
     */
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

    /**
     * 按原标识、名称和类别恢复已停用的活动标签。
     *
     * @param id 活动标签标识
     * @param key 请求头中的幂等键
     * @param request 本次恢复启用操作的编辑版本
     * @return 包含已启用活动标签详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 标签不存在、已有同名启用标签，或状态、版本、幂等请求冲突时
     */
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

    /**
     * 局部修改立即生效的专注、休息和深度研究建议设置。
     *
     * @param key 请求头中的幂等键
     * @param request 编辑版本及本次提交的设置项
     * @return 包含最新作息设置的成功响应
     * @throws com.planloom.common.exception.BusinessException 缺少有效字段、编辑版本无效、版本冲突或幂等请求冲突时
     */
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

    /**
     * 为当前或未来业务日期创建立即生效的整日作息例外。
     *
     * @param key 请求头中的幂等键
     * @param request 目标业务日期及覆盖整日的时段
     * @return 包含新建作息例外详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 日期不可编辑、周模板未配置、已有例外、时段校验失败或幂等请求冲突时
     */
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

    /**
     * 整体替换一个当前或未来业务日期的作息例外时段。
     *
     * @param id 作息例外标识
     * @param key 请求头中的幂等键
     * @param request 编辑版本及新的整日时段
     * @return 包含更新后作息例外详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、版本、时段或幂等请求校验失败时
     */
    @Operation(summary = "修改作息例外", description = "Replaces all slots; today and future dates only.")
    @PutMapping("/schedule/exceptions/{exceptionId}")
    public Result<ScheduleExceptionVO> updateScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String key,
        @Valid @RequestBody UpdateScheduleExceptionDTO request) {

        return Result.success(schedule.updateException(id, key, request));
    }

    /**
     * 删除作息例外，使该业务日期恢复周模板作息。
     *
     * @param id 作息例外标识
     * @param baseVersion 删除操作的编辑版本
     * @param key 请求头中的幂等键
     * @return 数据为空的成功响应
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、版本、覆盖或幂等请求校验失败时
     */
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
