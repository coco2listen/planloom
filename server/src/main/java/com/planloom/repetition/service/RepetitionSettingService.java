package com.planloom.repetition.service;

import com.planloom.generated.model.RepetitionSettingsVO;
import java.time.Instant;

public interface RepetitionSettingService {
    void initializeDefaults(Instant now);
    RepetitionSettingsVO defaults();
}
