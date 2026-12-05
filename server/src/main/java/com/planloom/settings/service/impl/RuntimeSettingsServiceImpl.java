package com.planloom.settings.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.config.WorkspaceDataSource;
import com.planloom.execution.service.ExecutionService;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Counts;
import com.planloom.pendingchange.service.PendingChangeService;
import com.planloom.settings.model.enums.HealthServiceName;
import com.planloom.settings.model.enums.HealthStatus;
import com.planloom.settings.model.enums.LaunchMode;
import com.planloom.settings.model.dto.UpdateLaunchModeDTO;
import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.RuntimeStatusVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;
import com.planloom.settings.model.vo.TimeZoneVO;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.RuntimeSettingsService;
import com.planloom.setup.service.PlanningSpaceService;
import java.lang.management.ManagementFactory;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 从当前进程、数据源和业务时钟生成健康状态、顶栏信息及业务时区候选。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RuntimeSettingsServiceImpl implements RuntimeSettingsService {
    private final WorkspaceDataSource workspaceDataSource;
    private final LocalEnvironment environment;
    private final Instant startedAt = ProcessHandle.current().info().startInstant()
        .orElseGet(() -> Instant.ofEpochMilli(ManagementFactory.getRuntimeMXBean().getStartTime()));
    private final RuntimeRestart restart;
    private final Clock clock;
    private final BusinessDayService days;
    private final PendingChangeService pendingChanges;
    private final PlanningSpaceService spaces;
    private final ExecutionService execution;

    @Override
    public RuntimeStatusVO status() {
        String serviceUrl = "http://127.0.0.1:" + environment.port();
        return new RuntimeStatusVO("UNMANAGED", ProcessHandle.current().pid(), serviceUrl, startedAt, null, null,
            LaunchMode.MANUAL, null, Instant.now());
    }

    @Override
    public RuntimeStatusVO updateLaunchMode(UpdateLaunchModeDTO body) {
        if (body.mode() == UpdateLaunchModeDTO.Target.MANUAL) {
            return status();
        }
        throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.LAUNCH_MODE_UPDATE_FAILED,
            "请从源码手动启动 Planloom。");
    }

    @Override
    public Runnable prepareRestart(UUID relocationId) {
        return relocationId == null ? restart.prepare()
            : spaces.prepareRelocationRestart(relocationId, restart::prepare);
    }

    @Override
    public HealthVO health() {
        HealthStatus status = workspaceDataSource.healthy() ? HealthStatus.UP : HealthStatus.DEGRADED;
        return new HealthVO(ProcessHandle.current().pid(), HealthServiceName.PLANLOOM, status);
    }

    @Override
    public AppShellVO appShell(boolean includeRunningTimer) {
        boolean ready = workspaceDataSource.available();
        if (!ready) {
            return new AppShellVO(null, 0, 0, 0, null);
        }
        Counts counts = pendingChanges.counts();
        String revision = includeRunningTimer ? execution.runningTimerRevision().orElse("") : null;
        return new AppShellVO(days.today(), counts.goals(), counts.rules(), counts.tasks(), revision);
    }

    @Override
    public TimeZoneListVO timeZones() {
        Instant now = clock.instant();
        List<TimeZoneVO> items = ZoneId.getAvailableZoneIds().stream().sorted().map(ZoneId::of)
            .map(zone -> new TimeZoneVO(zone.getDisplayName(TextStyle.FULL, Locale.SIMPLIFIED_CHINESE),
                zone.getRules().getOffset(now).getTotalSeconds() / 60, zone.getId()))
            .toList();
        return new TimeZoneListVO(items, items.size());
    }
}
