package com.planloom.setup.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.setup.mapper.PlanningSpaceMapper;
import com.planloom.setup.model.dto.CompleteWelcomeStepDTO;
import com.planloom.setup.model.entity.PlanningSpace;
import com.planloom.setup.model.enums.WelcomeStep;
import com.planloom.setup.model.vo.WelcomeProgressVO;
import com.planloom.setup.service.WelcomeService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在规划空间中保存首次引导的步骤及完成标记。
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
    public WelcomeProgressVO complete(CompleteWelcomeStepDTO body) {
        PlanningSpace space = spaces.selectById(1L);
        int previous = space.getWelcomeStep() == null ? -1 : space.getWelcomeStep().ordinal();
        if (body.step().ordinal() <= previous) {
            return progress(space);
        }
        if (body.step().ordinal() != previous + 1) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.INVALID_STATUS_TRANSITION, "请按顺序完成首次引导。");
        }
        if (body.step() == WelcomeStep.SCHEDULE && !schedules.hasTemplateSlots()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.WELCOME_STEP_INVALID,
                "请至少保存一个作息时段。");
        }
        if ((body.step() == WelcomeStep.AI) != (body.aiSkipped() != null)) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.WELCOME_STEP_INVALID,
                "请在 AI 集成步骤记录是否跳过。");
        }
        space.setWelcomeStep(body.step());
        if (body.step() == WelcomeStep.AI) {
            space.setWelcomeAiSkipped(body.aiSkipped());
        }
        if (body.step() == WelcomeStep.FINISH) {
            space.setWelcomeCompletedAt(clock.millis());
        }
        spaces.updateById(space);
        return progress(space);
    }

    private static WelcomeProgressVO progress(PlanningSpace space) {
        Long completedAt = space.getWelcomeCompletedAt();
        return new WelcomeProgressVO(space.getWelcomeStep(), space.getWelcomeAiSkipped(),
            completedAt == null ? null : Instant.ofEpochMilli(completedAt));
    }
}
