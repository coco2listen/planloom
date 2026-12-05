package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;
import com.planloom.settings.service.BusinessDaySettingsService;
import com.planloom.settings.service.RuntimeSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SettingsController {
    private final RuntimeSettingsService runtime;
    private final BusinessDaySettingsService settings;

    @GetMapping("/health")
    public Result<HealthVO> getHealth() {

        return Result.success(runtime.health());
    }

    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell(
        @RequestParam(name = "includeRunningTimer", defaultValue = "false") boolean includeRunningTimer) {

        return Result.success(runtime.appShell(includeRunningTimer));
    }

    @GetMapping("/time-zones")
    public Result<TimeZoneListVO> listTimeZones() {

        return Result.success(runtime.timeZones());
    }

    @GetMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> getBusinessDaySettings() {

        return Result.success(settings.read());
    }

    @PutMapping("/settings/business-day")
    public Result<BusinessDaySettingsVO> updateBusinessDaySettings(
        @Valid @RequestBody UpdateBusinessDaySettingsDTO body) {

        return Result.success(settings.update(body));
    }

}
