package com.planloom.repetition.service.impl;

import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.mapper.RepetitionSettingMapper;
import com.planloom.repetition.model.entity.RepetitionSetting;
import com.planloom.repetition.service.RepetitionSettingService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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
    private final RepetitionSettingMapper settings;

    @Override
    @Transactional(readOnly = true)
    public RepetitionSettingsVO defaults() {
        RepetitionSetting row = settings.selectById(1L);
        return new RepetitionSettingsVO(
            row.getVersion(),
            row.getRound1Days(),
            row.getRound2Days(),
            row.getRound3Days(),
            row.getRound4Days(),
            row.getRound5Days());
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void initializeDefaults(Instant now) {
        RepetitionSetting row = new RepetitionSetting();
        row.setId(1L);
        row.setUpdatedAt(now.toEpochMilli());
        settings.insert(row);
    }
}
