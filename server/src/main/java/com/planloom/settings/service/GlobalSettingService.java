package com.planloom.settings.service;

import com.planloom.settings.model.entity.GlobalSetting;
import java.util.List;

public interface GlobalSettingService {
    public GlobalSetting read();

    public void updateFocusCycle(int focusMinutes, int restMinutes);

    public void updateRepetitionIntervals(List<Integer> intervals);

    public void updateResearchAdvice(boolean enabled);
}
