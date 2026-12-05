package com.planloom.repetition.service;

import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;

public interface RepetitionSettingService {

    public RepetitionSettingsVO defaults();

    public RepetitionSettingsVO updateSettings(UpdateRepetitionSettingsDTO request);

}
