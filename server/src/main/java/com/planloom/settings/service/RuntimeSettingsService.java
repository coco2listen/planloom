package com.planloom.settings.service;

import com.planloom.settings.model.vo.AppShellVO;
import com.planloom.settings.model.vo.HealthVO;
import com.planloom.settings.model.vo.TimeZoneListVO;

public interface RuntimeSettingsService {
    public HealthVO health();

    public AppShellVO appShell(boolean includeRunningTimer);

    public TimeZoneListVO timeZones();

}
