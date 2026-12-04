package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.dto.UpdateLaunchModeDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.RuntimeStatusVO;
import com.planloom.settings.model.vo.BusinessDaySettingsOutcomeVO;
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
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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
            + "success. Available when the planning space is unavailable.")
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
     * 受理重启请求，响应发出后执行重启。
     *
     * @param relocationId 关联的原搬迁标识，可空
     * @return 重启交接已准备
     * @throws com.planloom.common.exception.BusinessException 无法准备重启
     */
    @Operation(summary = "重启本地服务",
        description = "Web only. Accepts a restart of the current process at the same address. "
            + "Available when the planning space is unavailable. When a relocation identity is supplied, "
            + "it must match the current pending relocation before restart preparation. "
            + "Success confirms that the restart is prepared; "
            + "use the health check to observe the new process. If the connection closes before a response is "
            + "received, check health before retrying.")
    @PostMapping(RestartResponse.PATH)
    public Result<Void> restartLocalService(
        @RequestHeader(value = "X-Planloom-Relocation-Id", required = false) UUID relocationId) {

        request.setAttribute(RestartResponse.ACTION, runtime.prepareRestart(relocationId));
        return Result.success(null);
    }

    /**
     * 检查本地服务身份、进程及数据库是否可用。
     *
     * @return 进程标识与健康状态
     */
    @McpTool("get_health")
    @Operation(summary = "健康检查")
    @GetMapping("/health")
    public Result<HealthVO> getHealth() {

        return Result.success(runtime.health());
    }

    /**
     * 读取 Web 顶栏使用的业务日期与待确认变更。
     *
     * @param includeRunningTimer 是否包含全局计时修订标识
     * @return 顶栏状态，规划空间不可用时业务日期为空
     */
    @Operation(summary = "读取顶栏状态")
    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell(
        @RequestParam(name = "includeRunningTimer", defaultValue = "false") boolean includeRunningTimer) {

        return Result.success(runtime.appShell(includeRunningTimer));
    }

    /**
     * 列出业务日期设置表单可选的业务时区。
     *
     * @return 时区标识、中文显示名称及查询时刻的偏移
     */
    @Operation(
        summary = "列出业务时区候选",
        description = "Time zone candidates for the business day settings dialog, from java.time "
            + "ZoneId.getAvailableZoneIds(). offsetMinutes is the offset at the server current time for"
            + " display only and is not a fixed yearly offset; displayName is the Chinese display name."
            + " Clients submit and the backend computes with zoneId only, never with a display name or "
            + "offset (ticket 52 Q9). Available when the planning space is unavailable.")
    @GetMapping("/time-zones")
    public Result<TimeZoneListVO> listTimeZones() {

        return Result.success(runtime.timeZones());
    }

    /**
     * 读取当前生效和最近保存的日界配置，并按调用渠道返回操作权限。
     *
     * @return 日界配置、相邻业务日区间与可用操作
     * @throws com.planloom.common.exception.BusinessException 规划空间不可用或业务日区间无效
     */
    @McpTool("get_business_day_settings")
    @Operation(
        summary = "读取业务日界与业务时区",
        description = "The current and last saved day boundary and time zone, their editable configuration "
            + "version, and the current and next business date intervals. Shared with MCP "
            + "(get_business_day_settings); contains no local paths. Only Web callers receive the CHANGE action.")
    @GetMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> getBusinessDaySettings() {

        return Result.success(settings.read(SecurityConfig.isMcp(request)));
    }

    /**
     * 校验并保存业务日期设置，或取消一项尚未生效的配置。
     *
     * @param idempotencyKey 客户端提交的幂等键
     * @param body 拟定配置及编辑所依据的版本
     * @return 本次保存或取消的原始结果
     * @throws com.planloom.common.exception.BusinessException 版本冲突、日界调整无法应用或幂等键冲突
     */
    @Operation(
        summary = "修改业务日界与业务时区",
        description = "Web only. Checks the configuration version and recalculates affected intervals and "
            + "schedule exceptions in one write transaction. Replaces the initial configuration immediately "
            + "when no business day is fixed; otherwise schedules or replaces a future configuration. "
            + "Saving the current values cancels a pending configuration. A pending configuration referenced "
            + "by a fixed business day cannot be replaced or cancelled. An idempotent replay returns the "
            + "original outcome and date.")
    @PutMapping("/settings/business-day")
    public Result<BusinessDaySettingsOutcomeVO> updateBusinessDaySettings(
        @Nullable @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key",
            required = false) String idempotencyKey,
        @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {

        return Result.success(settings.update(idempotencyKey, body));
    }

    /**
     * 核实指定业务日期设置请求是否已提交。
     *
     * @param key 原请求幂等键
     * @param body 原写入载荷
     * @return 已提交的结果或空数据
     * @throws com.planloom.common.exception.BusinessException 原键与载荷不符
     */
    @Operation(
        summary = "核实业务日期设置结果",
        description = "Web only. Reads the outcome of the original key and request body in the current planning "
            + "space. Does not apply or retry the update. Returns null if the request has not committed.")
    @PostMapping("/settings/business-day/result")
    public Result<BusinessDaySettingsOutcomeVO> readBusinessDaySettingsResult(
        @NotNull @Size(min = 1, max = 128) @RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {

        return Result.success(settings.readUpdateResult(key, body));
    }
}
