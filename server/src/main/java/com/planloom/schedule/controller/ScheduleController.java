package com.planloom.schedule.controller;

import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.schedule.model.dto.CreateActivityTagDTO;
import com.planloom.schedule.model.dto.CreateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.SaveScheduleTemplateDTO;
import com.planloom.schedule.model.dto.UpdateActivityTagDTO;
import com.planloom.schedule.model.dto.UpdateScheduleExceptionDTO;
import com.planloom.schedule.model.dto.UpdateScheduleSettingsDTO;
import com.planloom.schedule.model.enums.ActivityTagCategory;
import com.planloom.schedule.model.vo.ActivityTagListVO;
import com.planloom.schedule.model.vo.ActivityTagVO;
import com.planloom.schedule.model.vo.EffectiveScheduleVO;
import com.planloom.schedule.model.vo.ScheduleExceptionVO;
import com.planloom.schedule.model.vo.SchedulePageVO;
import com.planloom.schedule.model.vo.ScheduleSettingsVO;
import com.planloom.schedule.model.vo.ScheduleTemplateHistoryVO;
import com.planloom.schedule.model.vo.ScheduleTemplateVersionVO;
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
 * 绑定作息相关 HTTP 请求并返回长期配置、有效作息与写入结果。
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
     * 读取作息页的长期配置。
     *
     * @return 包含最新保存的作息模板、日界、标签和设置的成功响应
     */
    @Operation(
        summary = "读取作息页聚合数据",
        description = "Schedule page aggregate for the long-term template (ADR 0017). Never writes or pins business days.")
    @GetMapping("/schedule")
    public Result<SchedulePageVO> getSchedulePage() {

        return Result.success(schedule.page());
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
     * 按保存顺序分页读取当前规划空间的作息模板版本及其格配置。
     *
     * @param versionId 精确模板版本，省略时读取各版本
     * @param before 上一页响应中的游标，省略时从最新版本开始
     * @param limit 返回的最大版本数
     * @return 完整模板、来源和续页游标
     * @throws BusinessException 版本标识或游标无效时
     */
    @McpTool("list_schedule_template_versions")
    @Operation(summary = "读取已保存的作息模板历史",
        description = "Read saved template versions in the current planning space, newest first, including full slots "
            + "and weekday overrides with their recorded operation. Uses current activity tag display names. "
            + "Matching content or an empty result cannot establish the outcome of an individual request.")
    @GetMapping("/schedule/template-versions")
    public Result<ScheduleTemplateHistoryVO> listScheduleTemplateVersions(
        @Nullable @Pattern(regexp = "^[1-9][0-9]{0,18}$") @RequestParam(required = false) String versionId,
        @Nullable @Size(min = 1, max = 32) @RequestParam(required = false) String before,
        @Min(1) @Max(50) @RequestParam(defaultValue = "20") int limit) {

        return Result.success(schedule.templateHistory(versionId, before, limit));
    }

    /**
     * 保存基础模板及可选的整日星期覆盖，自保存时刻生效。
     *
     * @param key 请求头中的幂等键
     * @param pid 编辑器确认规划空间时的进程，空值表示旧调用方没有进程条件
     * @param version 编辑器已读取的模板版本，空值表示旧调用方没有版本条件
     * @param request 本次保存的作息模板
     * @return 包含新作息模板版本的成功响应
     * @throws com.planloom.common.exception.BusinessException 幂等请求冲突、时段重叠或标签不可用时
     */
    @Operation(summary = "保存基础模板和星期覆盖",
        description = "Saves one template version with optional whole-day weekday overrides. It takes effect at save "
            + "time; elapsed time today keeps the previous schedule, and an exception today still wins (ADR 0017).")
    @PutMapping("/schedule/template")
    public Result<ScheduleTemplateVersionVO> saveScheduleTemplate(
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Nullable @Pattern(regexp = "^(unconfigured|[0-9]{1,19})$") @RequestHeader(
            value = "X-Planloom-Template-Version", required = false) String version,
        @Nullable @Pattern(regexp = "^[0-9]{1,19}$") @RequestHeader(value = "X-Planloom-Service-Pid",
            required = false) String pid,
        @Valid @RequestBody SaveScheduleTemplateDTO request) {

        if (pid != null && !pid.equals(Long.toString(ProcessHandle.current().pid()))) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "服务进程已更换，请读回作息");
        }
        AuditService.Replay<ScheduleTemplateVersionVO> result = schedule.saveTemplate(key, version, request);
        response.setStatus(result.status());
        return Result.success(result.body());
    }

    /**
     * 用原请求核实模板是否已保存。
     *
     * @param key 原幂等键
     * @param request 原保存请求
     * @return 原请求保存的版本，尚未保存时数据为空
     * @throws com.planloom.common.exception.BusinessException 原幂等键用于其他请求时
     */
    @Operation(summary = "核实作息模板保存结果",
        description = "Web-only read of a committed template save in the current planning space using the original key "
            + "and body. This operation never saves a template. Data is null when the original key has not committed.")
    @PostMapping("/schedule/template/result")
    public Result<ScheduleTemplateVersionVO> readScheduleTemplateResult(
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody SaveScheduleTemplateDTO request) {

        AuditService.Replay<ScheduleTemplateVersionVO> saved = schedule.readTemplateResult(key, request);
        return Result.success(saved == null ? null : saved.body());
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
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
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
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateActivityTagDTO request) {

        return Result.success(schedule.updateTag(id, key, request));
    }

    /**
     * 停用活动标签，检查当前或待生效作息模板及当前或未来作息例外中的引用。
     *
     * @param id 活动标签标识
     * @param key 请求头中的幂等键
     * @param request 本次停用操作的编辑版本
     * @return 包含已停用活动标签详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 标签不存在、仍被作息引用，或状态、版本、幂等请求冲突时
     */
    @Operation(
        summary = "停用活动标签",
        description = "Checks references in the same write transaction: the current template, a template deferred to tomorrow "
            + "and today-or-future exceptions block it (409 ACTIVITY_TAG_IN_USE with the typed "
            + "list). History, past configuration and plans never block.")
    @PostMapping("/activity-tags/{tagId}/disable")
    public Result<ActivityTagVO> disableActivityTag(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("tagId") String id,
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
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
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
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
        description = "Updates focus and rest minutes, whether rest must start on time, and the research advice "
            + "switch. New scheduling uses the saved preferences. Previously confirmed delayed rest remains in its "
            + "plan version.")
    @PatchMapping("/schedule/settings")
    public Result<ScheduleSettingsVO> updateScheduleSettings(
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateScheduleSettingsDTO request) {

        return Result.success(schedule.updateSettings(key, request));
    }

    /**
     * 核实指定作息设置请求是否已提交。
     *
     * @param key 原请求幂等键
     * @param request 原写入载荷
     * @return 已提交请求对应的当前设置或空数据
     * @throws com.planloom.common.exception.BusinessException 原键与载荷不符
     */
    @Operation(
        summary = "核实作息设置结果",
        description = "Web only. Matches the original key and request body in the current planning space. "
            + "Returns the current preferences if the request committed, or null. Does not write preferences.")
    @PostMapping("/schedule/settings/result")
    public Result<ScheduleSettingsVO> readScheduleSettingsResult(
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateScheduleSettingsDTO request) {

        return Result.success(schedule.readSettingsResult(key, request));
    }

    /**
     * 为当前或未来业务日期创建作息例外。
     *
     * @param key 请求头中的幂等键
     * @param request 目标业务日期及覆盖整日的时段
     * @return 包含新建作息例外详情的成功响应
     * @throws com.planloom.common.exception.BusinessException 日期不可编辑、已有例外、时段校验失败或幂等请求冲突时
     */
    @Operation(
        summary = "新建作息例外",
        description = "Starts at save time today or the business day start on a future date; does not pin "
            + "the business day. Prefill from getEffectiveSchedule.")
    @PostMapping("/schedule/exceptions")
    @ResponseStatus(HttpStatus.CREATED)
    public Result<ScheduleExceptionVO> createScheduleException(
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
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
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key,
        @Valid @RequestBody UpdateScheduleExceptionDTO request) {

        return Result.success(schedule.updateException(id, key, request));
    }

    /**
     * 删除作息例外，使该业务日期恢复作息模板作息。
     *
     * @param id 作息例外标识
     * @param baseVersion 删除操作的编辑版本
     * @param key 请求头中的幂等键
     * @return 数据为空的成功响应
     * @throws com.planloom.common.exception.BusinessException 例外不存在、日期不可编辑、版本、覆盖或幂等请求校验失败时
     */
    @Operation(
        summary = "删除作息例外",
        description = "The template resumes from now today or from the business day start on future dates. Not a permanent "
            + "deletion of business history (schema.md 4.8).")
    @DeleteMapping("/schedule/exceptions/{exceptionId}")
    public Result<Void> deleteScheduleException(
        @Pattern(regexp = "^[0-9]{1,19}$") @PathVariable("exceptionId") String id,
        @NotNull @Min(value = 0L) @Valid @RequestParam(value = "baseVersion", required = true) Long baseVersion,
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = false) String key) {

        schedule.deleteException(id, key, baseVersion);
        return Result.success(null);
    }
}
