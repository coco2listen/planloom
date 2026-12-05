package com.planloom.settings.service.impl;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.settings.mapper.GlobalSettingMapper;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.settings.service.GlobalSettingService;
import java.time.Clock;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class GlobalSettingServiceImpl implements GlobalSettingService {
    private static final int REPETITION_INTERVAL_COUNT = 5;

    private final GlobalSettingMapper settings;
    private final Clock clock;

    @Override
    public GlobalSetting read() {
        return settings.selectById(GlobalSetting.ID);
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updateFocusCycle(int focusMinutes, int restMinutes) {
        settings.update(change().set("focus_minutes", focusMinutes).set("rest_minutes", restMinutes));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updateRepetitionIntervals(List<Integer> intervals) {
        if (intervals.size() != REPETITION_INTERVAL_COUNT) {
            throw new IllegalArgumentException("Exactly five repetition intervals are required");
        }
        settings.update(change()
            .set("interval_days_1", intervals.get(0))
            .set("interval_days_2", intervals.get(1))
            .set("interval_days_3", intervals.get(2))
            .set("interval_days_4", intervals.get(3))
            .set("interval_days_5", intervals.get(4)));
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void updateResearchAdvice(boolean enabled) {
        settings.update(change().set("research_advice_enabled", enabled));
    }

    private UpdateWrapper<GlobalSetting> change() {
        return Wrappers.<GlobalSetting>update()
            .eq("id", GlobalSetting.ID)
            .set("updated_at", clock.millis());
    }
}
