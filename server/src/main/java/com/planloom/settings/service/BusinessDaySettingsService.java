package com.planloom.settings.service;

import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

public interface BusinessDaySettingsService {
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now);
    public BusinessDaySettingsVO read(boolean mcp);
    public BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request);
    public BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request);
}
