package com.planloom.repetition.service.impl;

import com.planloom.common.patch.FieldEdits;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.settings.service.GlobalSettingService;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.repetition.service.RepetitionSettingService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在初始化事务中建立复习设置，并从持久化记录读取默认复习间隔。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class RepetitionSettingServiceImpl implements RepetitionSettingService {

    private final GlobalSettingService settings;

    @Override
    @Transactional(readOnly = true)
    public RepetitionSettingsVO defaults() {
        return view(settings.read());
    }

    private static RepetitionSettingsVO view(GlobalSetting row) {
        return new RepetitionSettingsVO(
            0L,
            row.getIntervalDays1(),
            row.getIntervalDays2(),
            row.getIntervalDays3(),
            row.getIntervalDays4(),
            row.getIntervalDays5());
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public RepetitionSettingsVO updateSettings(UpdateRepetitionSettingsDTO request) {
        GlobalSetting row = settings.read();
        FieldEdits fields = new FieldEdits();
        Integer round1 = fields.submit("round1Days", row.getIntervalDays1(), request.round1Days());
        Integer round2 = fields.submit("round2Days", row.getIntervalDays2(), request.round2Days());
        Integer round3 = fields.submit("round3Days", row.getIntervalDays3(), request.round3Days());
        Integer round4 = fields.submit("round4Days", row.getIntervalDays4(), request.round4Days());
        Integer round5 = fields.submit("round5Days", row.getIntervalDays5(), request.round5Days());
        fields.requireSubmitted();
        if (fields.changed()) {
            settings.updateRepetitionIntervals(List.of(round1, round2, round3, round4, round5));
        }
        return view(settings.read());
    }
}
