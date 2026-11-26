package com.planloom.repetition.service.impl;

import com.planloom.audit.service.AuditService;
import com.planloom.audit.service.AuditService.Replay;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.VersionConflict;
import com.planloom.common.exception.VersionConflictField;
import com.planloom.repetition.model.dto.UpdateRepetitionSettingsDTO;
import com.planloom.repetition.model.vo.RepetitionSettingsVO;
import com.planloom.repetition.mapper.RepetitionSettingMapper;
import com.planloom.repetition.model.entity.RepetitionSetting;
import com.planloom.repetition.service.RepetitionSettingService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.openapitools.jackson.nullable.JsonNullable;
import org.springframework.http.HttpStatus;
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
        Replay<RepetitionSettingsVO> replay = audit.replay(
            key, UPDATE, false, request, null, saved -> view(settings.selectById(saved.resourceId())));
        return replay == null ? null : replay.body();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public RepetitionSettingsVO updateSettings(String key, UpdateRepetitionSettingsDTO request) {
        RepetitionSettingsVO replay = readSettingsResult(key, request);
        if (replay != null) {
            return replay;
        }

        RepetitionSetting row = settings.selectById(1L);
        List<IntervalChange> proposed = Stream.of(
            new IntervalChange("round1Days", row.getRound1Days(), request.round1Days(), row::setRound1Days),
            new IntervalChange("round2Days", row.getRound2Days(), request.round2Days(), row::setRound2Days),
            new IntervalChange("round3Days", row.getRound3Days(), request.round3Days(), row::setRound3Days),
            new IntervalChange("round4Days", row.getRound4Days(), request.round4Days(), row::setRound4Days),
            new IntervalChange("round5Days", row.getRound5Days(), request.round5Days(), row::setRound5Days))
            .filter(change -> change.after() != null)
            .toList();
        checkVersion(row, request.baseVersion(), proposed);
        List<IntervalChange> changes = proposed.stream()
            .filter(change -> !change.before().equals(change.after()))
            .toList();
        Instant now = clock.instant();
        long operationId = audit.operation(UPDATE, false, now);
        if (!changes.isEmpty()) {
            changes.forEach(change -> change.apply().accept(change.after()));
            row.setUpdatedAt(now.toEpochMilli());
            if (settings.updateById(row) != 1) {
                throw new IllegalStateException("复习设置写事务未更新已锁定的记录");
            }
            changes.forEach(change -> audit.revision(
                operationId, REPETITION, row.getId(), row.getVersion(), change.field(), change.before(),
                change.after()));
        }
        audit.record(key, UPDATE, false, request, null, 200, REPETITION, row.getId(), operationId, now);
        return view(row);
    }

    private void checkVersion(RepetitionSetting row, long baseVersion, List<IntervalChange> proposed) {
        long version = row.getVersion();
        if (proposed.isEmpty() || baseVersion > version) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "缺少有效的修改字段或编辑版本");
        }
        if (baseVersion == version) {
            return;
        }
        List<VersionConflictField> conflicts = new ArrayList<>();
        for (IntervalChange change : proposed) {
            audit.source(REPETITION, row.getId(), change.field(), baseVersion)
                .ifPresent(source -> conflicts.add(new VersionConflictField(
                    change.field(), FieldValue.integer(change.before()),
                    JsonNullable.of(FieldValue.integer(change.after())), source)));
        }
        if (!conflicts.isEmpty()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "修改字段已有更新",
                problem -> problem.setVersionConflict(
                    new VersionConflict(version, VersionConflict.OperationEnum.MODIFY, conflicts)));
        }
    }

    /**
     * 单轮默认间隔的提交值与更新方式。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record IntervalChange(String field, Integer before, Integer after, Consumer<Integer> apply) {
    }
}
