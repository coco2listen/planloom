package com.planloom.settings.service;

import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

public interface BusinessDaySettingsService {
    void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now);
    BusinessDaySettingsVO read(boolean mcp);
    BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request);
    BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request);
}
