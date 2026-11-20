package com.planloom.settings.service;

import com.planloom.generated.model.AppShellVO;
import com.planloom.generated.model.HealthVO;
import com.planloom.generated.model.TimeZoneListVO;

public interface RuntimeSettingsService {
    public HealthVO health();
    public AppShellVO appShell();
    public TimeZoneListVO timeZones();
}
