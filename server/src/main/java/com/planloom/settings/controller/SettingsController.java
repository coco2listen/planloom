package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.settings.model.dto.PreviewBusinessDayChangeDTO;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.dto.UpdateLaunchModeDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.RuntimeStatusVO;
import com.planloom.settings.model.vo.BusinessDayChangePreviewVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;
import com.planloom.settings.service.BusinessDaySettingsService;
import com.planloom.settings.service.RuntimeSettingsService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供健康检查、顶栏与时区查询，以及业务日界和业务时区的读取与变更。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SettingsController {
    private final RuntimeSettingsService runtime;
    private final BusinessDaySettingsService settings;
    private final HttpServletRequest request;

    /**
     * 读取当前进程和下次登录的实际配置。
     *
     * @return 本地服务运行配置
     */
    @Operation(summary = "读取运行配置",
        description = "Web only. Runtime status of the responding process and the launch mode read from the real "
            + "launchd configuration (07 Q5, Q6, Q13), kept separate. Calls launchctl outside any database "
            + "transaction with a timeout; a value that cannot be confirmed is UNKNOWN and is never shown as "
            + "success. Available before initialization.")
    @GetMapping("/settings/runtime")
    public Result<RuntimeStatusVO> getRuntimeStatus() {

        return Result.success(runtime.status());
    }

    /**
     * 按预期当前配置切换启动方式，并重读实际结果。
     *
     * @param body 用户选择和确认的启动方式
     * @return 写入后重读的本地服务运行配置
     */
    @Operation(summary = "切换启动方式",
        description = "Web only; no Idempotency-Key (ticket 52 Q4): setting the same target state again is harmless. "
            + "Only the Planloom LaunchAgent (its own label and plist) is written; other programs and user "
            + "configuration are never touched, and UNRECOGNIZED as expectedMode only allows rewriting that Planloom "
            + "plist after the user chose a mode. The current process is never restarted or stopped. After writing, "
            + "the real state is read back and returned; a plist write alone is never reported as success. "
            + "409 LAUNCH_MODE_CHANGED when the actual mode is neither expectedMode nor the target; "
            + "500 LAUNCH_MODE_UPDATE_FAILED with the reason, path and the re-read actual mode "
            + "(UNKNOWN when it cannot be confirmed). Raw exception output is never returned.")
    @PutMapping("/settings/runtime/launch-mode")
    public Result<RuntimeStatusVO> updateLaunchMode(@Valid @RequestBody UpdateLaunchModeDTO body) {

        return Result.success(runtime.updateLaunchMode(body));
    }

    /**
     * 检查本地服务身份和已经启用的数据库是否可用。
     *
     * @return 进程标识、初始化状态与健康状态
     */
    @McpTool("get_health")
    @Operation(
        summary = "健康检查",
        description = "Minimal health check returning the Planloom service identity, its own pid, whether the "
            + "planning space is initialized and whether the initialized database is reachable. "
            + "Requires no token; an invalid MCP token still returns 401 and never falls back to "
            + "anonymous access. Only the Host check applies (no Origin, Sec-Fetch-Site or CSRF check)."
            + " It never triggers initialization, migration, snapshot generation or any other write, "
            + "and never returns paths, tokens, configuration or stack traces. Not initialized is not "
            + "DEGRADED (ticket 52 Q2).")
    @GetMapping("/health")
    public Result<HealthVO> getHealth() {

        return Result.success(runtime.health());
    }

    /**
     * 读取 Web 顶栏使用的初始化状态和当前业务日期。
     *
     * @return 顶栏状态，初始化前业务日期为空
     */
    @Operation(
        summary = "读取顶栏状态",
        description = "Shared shell state for every Web page header. Works before initialization without "
            + "touching business tables.")
    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell() {

        return Result.success(runtime.appShell());
    }

    /**
     * 列出初始化和设置表单可选的业务时区。
     *
     * @return 时区标识、中文显示名称及查询时刻的偏移
     */
    @Operation(
        summary = "列出业务时区候选",
        description = "Time zone candidates for setup and the business day settings dialog, from java.time "
            + "ZoneId.getAvailableZoneIds(). offsetMinutes is the offset at the server current time for"
            + " display only and is not a fixed yearly offset; displayName is the Chinese display name."
            + " Clients submit and the backend computes with zoneId only, never with a display name or "
            + "offset (ticket 52 Q9). Available before initialization.")
    @GetMapping("/time-zones")
    public Result<TimeZoneListVO> listTimeZones() {

        return Result.success(runtime.timeZones());
    }

    /**
     * 读取当前、待生效与历史日界配置，并按调用渠道返回操作权限。
     *
     * @return 日界配置、相邻业务日区间与可用操作
     * @throws com.planloom.common.exception.BusinessException 规划空间尚未初始化或业务日区间无效
     */
    @McpTool("get_business_day_settings")
    @Operation(
        summary = "读取业务日界与业务时区",
        description = "Current, scheduled (at most one not yet effective change, ticket 52 Q8) and historical "
            + "day boundary and business time zone configurations, plus the current and next business "
            + "date with their actual intervals. Shared with MCP (get_business_day_settings); contains "
            + "no local paths. The change action is Web only, so MCP callers see it in neither "
            + "allowedActions nor blockedActions.")
    @GetMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> getBusinessDaySettings() {

        return Result.success(settings.read(SecurityConfig.isMcp(request)));
    }

    /**
     * 估算日界或时区变更的生效时间和对作息例外的影响。
     *
     * @param body 拟定的业务时区和日界
     * @return 生效预览及提交时用于校验的预览依据
     * @throws com.planloom.common.exception.BusinessException 拟定设置无效或规划空间尚未初始化
     */
    @Operation(
        summary = "预览业务日界与业务时区修改",
        description = "Web only and side-effect free: no write, no revision, no Idempotency-Key. Returns the "
            + "current and proposed configuration, the effective date or null when the change cannot be"
            + " applied, why the date was delayed, the transition day interval and duration, every "
            + "schedule exception on or after the effective date with its re-resolved result, the "
            + "blocking reasons and previewBasis. A change that cannot be applied is still a 200 with "
            + "applicable false.")
    @PostMapping("/settings/business-day/preview")
    public Result<BusinessDayChangePreviewVO> previewBusinessDayChange(
        @Valid @RequestBody PreviewBusinessDayChangeDTO body) {

        return Result.success(settings.preview(body));
    }

    /**
     * 验证提交所依据的预览，并安排业务日界或时区变更。
     *
     * @param idempotencyKey 客户端提交的幂等键
     * @param body 拟定配置及确认的预览依据
     * @return 写入后的业务日期设置
     * @throws com.planloom.common.exception.BusinessException 变更冲突、预览过期、日界调整无法应用或幂等键冲突
     */
    @Operation(
        summary = "修改业务日界与业务时区",
        description = "Web only. Writes a new immutable day_boundary_setting row effective from the date the "
            + "preview computed (ADR 0001, schema 4.1); existing plans, execution records and fixed "
            + "business days are unchanged. In one write transaction the backend re-checks that no "
            + "other change is scheduled (409 BUSINESS_DAY_CHANGE_SCHEDULED), recomputes the preview "
            + "with the same impact calculation and compares previewBasis (409 PREVIEW_OUTDATED), and "
            + "rejects a change that cannot be applied (422 BUSINESS_DAY_CHANGE_INVALID with the "
            + "blocking reasons). Schedule exceptions are re-resolved when read and are not rewritten. "
            + "The snapshot window follows the new configuration only when it takes effect (07 Q11.10)."
            + " New configurations accept whole hours only; stored historical configurations keep any "
            + "valid HH:mm (ticket 52 Q17).")
    @PutMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> updateBusinessDaySettings(
        @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key",
            required = true) String idempotencyKey,
        @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {

        return Result.success(settings.update(idempotencyKey, body));
    }
}
