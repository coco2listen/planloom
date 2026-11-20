package com.planloom.repetition.service;

import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import java.time.Instant;

public interface RepetitionSettingService {
    public void initializeDefaults(Instant now);
    public RepetitionSettingsVO defaults();
}
