package com.planloom.setup.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.setup.mapper.PlanningSpaceMapper;
import com.planloom.setup.model.entity.PlanningSpace;
import com.planloom.setup.model.vo.WelcomeProgressVO;
import com.planloom.setup.service.WelcomeService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在规划空间中保存首次引导的完成记录。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class WelcomeServiceImpl implements WelcomeService {
    private final PlanningSpaceMapper spaces;
    private final ScheduleService schedules;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public WelcomeProgressVO read() {
        return progress(spaces.selectById(1L));
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public WelcomeProgressVO complete(boolean aiSkipped) {
        PlanningSpace space = spaces.selectById(1L);
        if (space.getWelcomeCompletedAt() != null) {
            return progress(space);
        }
        if (!schedules.hasSavedTemplate()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.WELCOME_STEP_INVALID,
                "请先保存作息基础模板。");
        }

        long completedAt = clock.millis();
        spaces.update(Wrappers.<PlanningSpace>update().eq("id", space.getId())
            .set("welcome_ai_skipped", aiSkipped).set("welcome_completed_at", completedAt));
        return new WelcomeProgressVO(aiSkipped, Instant.ofEpochMilli(completedAt));
    }

    private static WelcomeProgressVO progress(PlanningSpace space) {
        Long completedAt = space.getWelcomeCompletedAt();
        return new WelcomeProgressVO(space.getWelcomeAiSkipped(),
            completedAt == null ? null : Instant.ofEpochMilli(completedAt));
    }
}
