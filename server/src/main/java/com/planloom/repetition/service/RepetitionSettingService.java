package com.planloom.repetition.service;

import com.planloom.generated.model.RepetitionSettingsVO;
import java.time.Instant;

public interface RepetitionSettingService {
    public void initializeDefaults(Instant now);
    public RepetitionSettingsVO defaults();
}
