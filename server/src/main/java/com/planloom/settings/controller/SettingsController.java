package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.RoutingDataSource;
import com.planloom.config.SecurityConfig;
import com.planloom.generated.model.AppShellVO;
import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.HealthStatus;
import com.planloom.generated.model.HealthVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.TimeZoneListVO;
import com.planloom.generated.model.TimeZoneVO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDaySettingsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequiredArgsConstructor
public class SettingsController {
    private final RoutingDataSource routing;
    private final Clock clock;
    private final BusinessDayService days;
    private final BusinessDaySettingsService settings;
    private final HttpServletRequest request;

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/health",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<HealthVO> getHealth() {
        HealthStatus status = routing.healthy() ? HealthStatus.UP : HealthStatus.DEGRADED;
        HealthVO health = new HealthVO(
                HealthVO.ServiceEnum.PLANLOOM,
                ProcessHandle.current().pid(),
                status,
                routing.isReady());
        return Result.success(health);
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/app-shell",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<AppShellVO> getAppShell() {
        boolean ready = routing.isReady();
        AppShellVO shell = new AppShellVO(ready, 0, 0, 0);
        if (ready) {
            shell.currentBusinessDate(days.today());
        }
        return Result.success(shell);
    }

    @RequestMapping(
        method = RequestMethod.GET,
        value = "/api/time-zones",
        produces = { "application/json", "application/problem+json" }
    )
    public Result<TimeZoneListVO> listTimeZones() {
        Instant now = clock.instant();
        List<TimeZoneVO> items = ZoneId.getAvailableZoneIds().stream().sorted().map(ZoneId::of)
                .map(zone -> new TimeZoneVO(zone.getId(), zone.getRules().getOffset(now).getTotalSeconds() / 60,
                        zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE)))
                .toList();
        return Result.success(new TimeZoneListVO(items, items.size()));
    }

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
