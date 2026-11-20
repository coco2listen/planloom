package com.planloom.settings.service.impl;

import com.planloom.config.RoutingDataSource;
import com.planloom.generated.model.AppShellVO;
import com.planloom.generated.model.HealthStatus;
import com.planloom.generated.model.HealthVO;
import com.planloom.generated.model.TimeZoneListVO;
import com.planloom.generated.model.TimeZoneVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.RuntimeSettingsService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class RuntimeSettingsServiceImpl implements RuntimeSettingsService {
    private final RoutingDataSource routing;
    private final Clock clock;
    private final BusinessDayService days;

    @Override
    public HealthVO health() {
        HealthStatus status = routing.healthy() ? HealthStatus.UP : HealthStatus.DEGRADED;
        return new HealthVO(
                HealthVO.ServiceEnum.PLANLOOM,
                ProcessHandle.current().pid(),
                status,
                routing.isReady());
    }

    @Override
    public AppShellVO appShell() {
        boolean ready = routing.isReady();
        AppShellVO shell = new AppShellVO(ready, 0, 0, 0);
        if (ready) {
            shell.currentBusinessDate(days.today());
        }
        return shell;
    }

    @Override
    public TimeZoneListVO timeZones() {
        Instant now = clock.instant();
        List<TimeZoneVO> items = ZoneId.getAvailableZoneIds().stream().sorted().map(ZoneId::of)
                .map(zone -> new TimeZoneVO(zone.getId(), zone.getRules().getOffset(now).getTotalSeconds() / 60,
                        zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE)))
                .toList();
        return new TimeZoneListVO(items, items.size());
    }
}
