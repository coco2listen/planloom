package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.settings.model.dto.PreviewBusinessDayChangeDTO;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.AppShellVO;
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

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SettingsController {
    private final RuntimeSettingsService runtime;
    private final BusinessDaySettingsService settings;
    private final HttpServletRequest request;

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

    @Operation(
        summary = "读取顶栏状态",
        description = "Shared shell state for every Web page header. Works before initialization without "
            + "touching business tables.")
    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell() {

        return Result.success(runtime.appShell());
    }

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
