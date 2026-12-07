package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.execution.service.ExecutionService;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.enums.SettingsEnums.HealthServiceName;
import com.planloom.settings.model.enums.SettingsEnums.HealthStatus;
import com.planloom.settings.model.vo.SettingsResponseVO.AppShellVO;
import com.planloom.settings.model.vo.SettingsResponseVO.BusinessDaySettingsVO;
import com.planloom.settings.model.vo.SettingsResponseVO.HealthVO;
import com.planloom.settings.model.vo.SettingsResponseVO.TimeZoneListVO;
import com.planloom.settings.model.vo.SettingsResponseVO.TimeZoneVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDaySettingsService;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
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
    private static final int SECONDS_PER_MINUTE = 60;

    private final Clock clock;
    private final BusinessDayService days;
    private final ExecutionService execution;
    private final BusinessDaySettingsService settings;

    @GetMapping("/health")
    public Result<HealthVO> getHealth() {
        return Result.success(new HealthVO(ProcessHandle.current().pid(), HealthServiceName.PLANLOOM, HealthStatus.UP));
    }

    @GetMapping("/app-shell")
    public Result<AppShellVO> getAppShell(
        @RequestParam(name = "includeRunningTimer", defaultValue = "false") boolean includeRunningTimer) {
        String revision = includeRunningTimer ? execution.runningTimerRevision().orElse("") : null;
        return Result.success(new AppShellVO(days.today(), revision));
    }

    @GetMapping("/time-zones")
    public Result<TimeZoneListVO> listTimeZones() {
        Instant now = clock.instant();
        List<TimeZoneVO> items = ZoneId.getAvailableZoneIds().stream().sorted().map(ZoneId::of)
            .map(zone -> new TimeZoneVO(zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE),
                zone.getRules().getOffset(now).getTotalSeconds() / SECONDS_PER_MINUTE, zone.getId()))
            .toList();
        return Result.success(new TimeZoneListVO(items, items.size()));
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
