package com.planloom.settings.service;

import com.planloom.settings.model.dto.PreviewBusinessDayChangeDTO;
import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.BusinessDayChangePreviewVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

public interface BusinessDaySettingsService {
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now);
    public BusinessDaySettingsVO read(boolean mcp);
    public BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request);
    public BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request);
}
