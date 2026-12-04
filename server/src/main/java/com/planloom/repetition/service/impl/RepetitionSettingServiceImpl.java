package com.planloom.repetition.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.WriteReceipt;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.FieldEdits;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.mapper.RepetitionSettingMapper;
import com.planloom.repetition.model.entity.RepetitionSetting;
import com.planloom.repetition.service.RepetitionSettingService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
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
    /** 复习默认间隔的审计实体类型。 */
    private static final String REPETITION = "REPETITION_SETTING";

    /** 修改默认间隔的 operationId。 */
    private static final String UPDATE = "updateRepetitionSettings";

    private final RepetitionSettingMapper settings;
    private final AuditService audit;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public RepetitionSettingsVO defaults() {
        return view(settings.selectById(1L));
    }

    private static RepetitionSettingsVO view(RepetitionSetting row) {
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

    @Override
    public RepetitionSettingsVO readSettingsResult(String key, UpdateRepetitionSettingsDTO request) {
        Replay<RepetitionSettingsVO> replay = settingsReceipt(key, request).replay(this::replayedSettings);
        return replay == null ? null : replay.body();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public RepetitionSettingsVO updateSettings(@Nullable String key, UpdateRepetitionSettingsDTO request) {
        WriteReceipt receipt = settingsReceipt(key, request);
        return receipt.write(this::replayedSettings, () -> {
            RepetitionSetting row = settings.selectById(1L);
            FieldEdits fields = new FieldEdits();
            Integer round1 = fields.submit("round1Days", row.getRound1Days(), request.round1Days());
            Integer round2 = fields.submit("round2Days", row.getRound2Days(), request.round2Days());
            Integer round3 = fields.submit("round3Days", row.getRound3Days(), request.round3Days());
            Integer round4 = fields.submit("round4Days", row.getRound4Days(), request.round4Days());
            Integer round5 = fields.submit("round5Days", row.getRound5Days(), request.round5Days());
            fields.check(audit, REPETITION, row.getId(), row.getVersion(), request.baseVersion(),
                "缺少有效的修改字段或编辑版本");
            Instant now = clock.instant();
            long operationId = receipt.operation(now);
            if (fields.changed()) {
                row.setRound1Days(round1);
                row.setRound2Days(round2);
                row.setRound3Days(round3);
                row.setRound4Days(round4);
                row.setRound5Days(round5);
                row.setUpdatedAt(now.toEpochMilli());
                if (settings.updateById(row) != 1) {
                    throw new IllegalStateException("复习设置写事务未更新已锁定的记录");
                }
                fields.revise(audit, operationId, REPETITION, row.getId(), row.getVersion());
            }
            return receipt.saveAndRead(200, REPETITION, row.getId(), operationId, now, () -> view(row));
        }).body();
    }

    private WriteReceipt settingsReceipt(@Nullable String key, UpdateRepetitionSettingsDTO request) {
        return new WriteReceipt(audit, key, UPDATE, false, request, null);
    }

    private RepetitionSettingsVO replayedSettings(AuditService.ReplayRecord saved) {
        return view(settings.selectById(saved.resourceId()));
    }
}
