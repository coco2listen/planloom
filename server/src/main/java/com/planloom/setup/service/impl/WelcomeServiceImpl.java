package com.planloom.setup.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.integration.model.enums.IntegrationState;
import com.planloom.integration.model.vo.IntegrationStatusVO;
import com.planloom.integration.service.IntegrationService;
import com.planloom.schedule.service.ScheduleService;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.setup.mapper.PlanningSpaceMapper;
import com.planloom.setup.model.entity.PlanningSpace;
import com.planloom.setup.model.vo.WelcomeProgressVO;
import com.planloom.setup.service.WelcomeService;
import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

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
    private final BusinessDayService businessDays;
    private final IntegrationService integrations;
    private final PlatformTransactionManager transactions;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public WelcomeProgressVO read() {
        return progress(spaces.selectById(1L));
    }

    @Override
    public WelcomeProgressVO complete() {
        TransactionTemplate read = new TransactionTemplate(transactions);
        read.setReadOnly(true);
        WelcomeProgressVO before = read.execute(status -> {
            WelcomeProgressVO current = progress(spaces.selectById(1L));
            if (current.completedAt() == null) {
                requireSchedule();
            }
            return current;
        });
        if (before.completedAt() != null) {
            return before;
        }

        // 安装器会等待外部程序，检查期间释放数据库连接。
        boolean installed = hasVerifiedIntegration();
        return new TransactionTemplate(transactions).execute(status -> completeAfterCheck(installed));
    }

    private boolean hasVerifiedIntegration() {
        try {
            IntegrationStatusVO status = integrations.status(null);
            return status.recordedDirectory() != null
                && status.clients().stream().anyMatch(client -> client.mcp().state() == IntegrationState.INSTALLED
                    && client.skills().state() == IntegrationState.INSTALLED);
        } catch (BusinessException failure) {
            return switch (failure.problem().getCode()) {
                case INTEGRATION_DIRECTORY_INVALID, INTEGRATION_DIRECTORY_NOT_FOUND,
                    INTEGRATION_DIRECTORY_NOT_WRITABLE, INTEGRATION_DIRECTORY_FORBIDDEN -> false;
                default -> throw failure;
            };
        }
    }

    private WelcomeProgressVO completeAfterCheck(boolean installed) {
        PlanningSpace space = spaces.selectById(1L);
        if (space.getWelcomeCompletedAt() != null) {
            return progress(space);
        }
        requireSchedule();
        Instant now = clock.instant();
        businessDays.currentDate(now);
        if (!installed) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.WELCOME_STEP_INVALID,
                "请先为同一个客户端安装 MCP 与 Skill，并检查 AI 集成状态。");
        }
        long completedAt = now.toEpochMilli();
        spaces.update(Wrappers.<PlanningSpace>update().eq("id", space.getId())
            .set("welcome_ai_skipped", false).set("welcome_completed_at", completedAt));
        return new WelcomeProgressVO(false, Instant.ofEpochMilli(completedAt));
    }

    private void requireSchedule() {
        if (!schedules.hasSavedTemplate()) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.WELCOME_STEP_INVALID,
                "请先保存作息基础模板。");
        }
    }

    private static WelcomeProgressVO progress(PlanningSpace space) {
        Long completedAt = space.getWelcomeCompletedAt();
        return new WelcomeProgressVO(space.getWelcomeAiSkipped(),
            completedAt == null ? null : Instant.ofEpochMilli(completedAt));
    }
}
