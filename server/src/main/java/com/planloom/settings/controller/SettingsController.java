package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.McpTool;
import com.planloom.config.SecurityConfig;
import com.planloom.generated.model.AppShellVO;
import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.HealthVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.TimeZoneListVO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.service.BusinessDaySettingsService;
import com.planloom.settings.service.RuntimeSettingsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class SettingsController {
    private final RuntimeSettingsService runtime;
    private final BusinessDaySettingsService settings;
    private final HttpServletRequest request;

    @McpTool("get_health")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/health",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<HealthVO> getHealth() {
        return Result.success(runtime.health());
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/app-shell",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<AppShellVO> getAppShell() {
        return Result.success(runtime.appShell());
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/time-zones",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<TimeZoneListVO> listTimeZones() {
        return Result.success(runtime.timeZones());
    }

    @McpTool("get_business_day_settings")
    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/settings/business-day",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<BusinessDaySettingsVO> getBusinessDaySettings() {
        return Result.success(settings.read(SecurityConfig.isMcp(request)));
    }

    @RequestMapping(
        method = RequestMethod.POST,
        value = "/api/settings/business-day/preview",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<BusinessDayChangePreviewVO> previewBusinessDayChange(
            @Valid @RequestBody PreviewBusinessDayChangeDTO body) {
        return Result.success(settings.preview(body));
    }

    @RequestMapping(
        method = RequestMethod.PUT,
        value = "/api/settings/business-day",
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    public Result<BusinessDaySettingsVO> updateBusinessDaySettings(
            @NotNull @Size(min = 1, max = 128) @RequestHeader(value = "Idempotency-Key", required = true) String idempotencyKey,
            @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {
        return Result.success(settings.update(idempotencyKey, body));
    }
}
