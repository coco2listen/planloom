package com.planloom.settings.service;

import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.BusinessDaySettingsOutcomeVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;

public interface BusinessDaySettingsService {
    public BusinessDaySettingsVO read();

    public BusinessDaySettingsOutcomeVO update(UpdateBusinessDaySettingsDTO request);
}
