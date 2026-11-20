package com.planloom.settings.service;

import com.planloom.generated.model.BusinessDayChangePreviewVO;
import com.planloom.generated.model.BusinessDaySettingsVO;
import com.planloom.generated.model.PreviewBusinessDayChangeDTO;
import com.planloom.generated.model.UpdateBusinessDaySettingsDTO;

public interface BusinessDaySettingsService {
    BusinessDaySettingsVO read(boolean mcp);
    BusinessDayChangePreviewVO preview(PreviewBusinessDayChangeDTO request);
    BusinessDaySettingsVO update(String key, UpdateBusinessDaySettingsDTO request);
}
