package com.planloom.settings.controller;

import com.planloom.common.result.Result;
import com.planloom.config.RoutingDataSource;
import com.planloom.config.SecurityConfig;
import com.planloom.generated.api.SettingsApi;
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
import java.time.Clock;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class SettingsController implements SettingsApi {
    private final RoutingDataSource routing;
    private final Clock clock;
    private final BusinessDayService days;
    private final BusinessDaySettingsService settings;
    private final HttpServletRequest request;

    @Override
    public ResponseEntity<Result<HealthVO>> getHealth() {
        var status = routing.healthy() ? HealthStatus.UP : HealthStatus.DEGRADED;
        var health = new HealthVO(HealthVO.ServiceEnum.PLANLOOM, ProcessHandle.current().pid(), status, routing.isReady());
        return ResponseEntity.ok(Result.success(health));
    }

    @Override
    public ResponseEntity<Result<AppShellVO>> getAppShell() {
        boolean ready = routing.isReady();
        var shell = new AppShellVO(ready, 0, 0, 0);
        if (ready) {
            shell.currentBusinessDate(days.today());
        }
        return ResponseEntity.ok(Result.success(shell));
    }

    @Override
    public ResponseEntity<Result<TimeZoneListVO>> listTimeZones() {
        var now = clock.instant();
        var items = ZoneId.getAvailableZoneIds().stream().sorted().map(ZoneId::of)
                .map(zone -> new TimeZoneVO(zone.getId(), zone.getRules().getOffset(now).getTotalSeconds() / 60,
                        zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE)))
                .toList();
        return ResponseEntity.ok(Result.success(new TimeZoneListVO(items, items.size())));
    }

    @Override
    public ResponseEntity<Result<BusinessDaySettingsVO>> getBusinessDaySettings() {
        return ResponseEntity.ok(Result.success(settings.read(SecurityConfig.isMcp(request))));
    }

    @Override
    public ResponseEntity<Result<BusinessDayChangePreviewVO>> previewBusinessDayChange(PreviewBusinessDayChangeDTO body) {
        return ResponseEntity.ok(Result.success(settings.preview(body)));
    }

    @Override
    public ResponseEntity<Result<BusinessDaySettingsVO>> updateBusinessDaySettings(String idempotencyKey, UpdateBusinessDaySettingsDTO body) {
        return ResponseEntity.ok(Result.success(settings.update(idempotencyKey, body)));
    }
}
