package com.planloom.execution.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.mapper.PlanItemMapper;
import com.planloom.dayplan.model.entity.PlanItem;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.time.Clock;
import java.time.Instant;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteErrorCode;

@Component
@Slf4j
public class ExecutionDeadlineNotification {
    private static final long MAX_LATENESS_MILLIS = 1_500;
    private static final long CONTENTION_RETRY_MILLIS = 100;
    private static final long CONTENTION_WINDOW_MILLIS = 5_000;
    private static final long DELIVERY_TIMEOUT_SECONDS = 2;

    private final Clock clock;
    private final Path helper;
    private final TaskScheduler scheduler;
    private final ExecutionSegmentMapper segments;
    private final UnplannedActivityMapper activities;
    private final PlanItemMapper planItems;
    private final DayPlanItemLookupService items;
    private final TransactionTemplate transaction;

    public ExecutionDeadlineNotification(Clock clock, TaskScheduler scheduler,
        ExecutionSegmentMapper segments, UnplannedActivityMapper activities, PlanItemMapper planItems,
        DayPlanItemLookupService items, PlatformTransactionManager transactions,
        @Value("${planloom.notification.executable:local/notification/build/Planloom Notifications.app/"
            + "Contents/MacOS/planloom-notification}") Path helper) {
        this.clock = clock;
        this.scheduler = scheduler;
        this.segments = segments;
        this.activities = activities;
        this.planItems = planItems;
        this.items = items;
        this.helper = helper.toAbsolutePath();
        this.transaction = new TransactionTemplate(transactions);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void restoreFutureDeadline() {
        long now = clock.millis();
        ExecutionSegment running = segments.selectOne(Wrappers.<ExecutionSegment>lambdaQuery()
            .isNull(ExecutionSegment::getEndedAt)
            .isNull(ExecutionSegment::getVoidedAt)
            .gt(ExecutionSegment::getTimerDeadlineAt, now));
        if (running != null) {
            scheduleDeadline(running.getId(), running.getTimerDeadlineAt());
        }
    }

    public void scheduleAfterCommit(ExecutionSegment segment) {
        Long deadline = segment.getTimerDeadlineAt();
        if (deadline == null) {
            return;
        }
        long id = segment.getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                scheduleDeadline(id, deadline);
            }
        });
    }

    private void scheduleDeadline(long id, long deadline) {
        schedule(() -> atDeadline(id, deadline), Instant.ofEpochMilli(deadline));
    }

    private void rescheduleDeadline(long id, long deadline, long delay) {
        schedule(() -> atDeadline(id, deadline), scheduler.getClock().instant().plusMillis(delay));
    }

    private void schedule(Runnable task, Instant start) {
        try {
            scheduler.schedule(task, start);
        } catch (TaskRejectedException failure) {
            log.warn("无法注册原定结束通知", failure);
        }
    }

    private void atDeadline(long id, long deadline) {
        long remaining = deadline - clock.millis();
        if (remaining > 0) {
            rescheduleDeadline(id, deadline, remaining);
            return;
        }
        if (remaining < -MAX_LATENESS_MILLIS || !Files.isExecutable(helper)) {
            return;
        }
        claimAndDeliver(id, deadline, scheduler.getClock().instant().plusMillis(CONTENTION_WINDOW_MILLIS));
    }

    private void claimAndDeliver(long id, long deadline, Instant retryUntil) {
        long untilDeadline = deadline - clock.millis();
        if (untilDeadline > 0) {
            rescheduleDeadline(id, deadline, untilDeadline);
            return;
        }
        if (!scheduler.getClock().instant().isBefore(retryUntil)) {
            return;
        }
        Notice claimed;
        try {
            claimed = transaction.execute(status -> claim(id, deadline));
        } catch (RuntimeException failure) {
            if (!contention(failure)) {
                log.warn("无法领取原定结束通知机会", failure);
                return;
            }
            Instant retryAt = scheduler.getClock().instant().plusMillis(CONTENTION_RETRY_MILLIS);
            if (retryAt.isBefore(retryUntil)) {
                schedule(() -> claimAndDeliver(id, deadline, retryUntil), retryAt);
            }
            return;
        }
        if (claimed != null) {
            Thread.startVirtualThread(() -> deliver(claimed));
        }
    }

    private Notice claim(long id, long deadline) {
        ExecutionSegment segment = segments.selectById(id);
        if (segment == null || !Objects.equals(segment.getTimerDeadlineAt(), deadline)) {
            return null;
        }
        boolean stopped = segment.getTimerStoppedAt() != null && segment.getTimerStoppedAt() <= deadline;
        boolean voided = segment.getVoidedAt() != null && segment.getVoidedAt() <= deadline;
        if (stopped || voided) {
            return null;
        }
        Long planId = segment.getPlanItemId();
        if (planId != null) {
            String title = items.currentItem(planId).map(DayPlanItemLookupService.CurrentItem::title).orElse(null);
            if (title == null) {
                return null;
            }
            int claimed = planItems.update(Wrappers.<PlanItem>lambdaUpdate()
                .eq(PlanItem::getId, planId).eq(PlanItem::getNoticeUsed, false)
                .set(PlanItem::getNoticeUsed, true));
            return claimed == 1 ? new Notice("plan-" + planId, title, deadline) : null;
        }
        Long activityId = segment.getUnplannedActivityId();
        UnplannedActivity activity = activities.selectById(activityId);
        if (activity == null) {
            return null;
        }
        int claimed = activities.update(Wrappers.<UnplannedActivity>lambdaUpdate()
            .eq(UnplannedActivity::getId, activityId).eq(UnplannedActivity::getNoticeUsed, false)
            .set(UnplannedActivity::getNoticeUsed, true));
        return claimed == 1 ? new Notice("schedule-" + activityId, activity.getName(), deadline) : null;
    }

    private static boolean contention(RuntimeException failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLTransientConnectionException) {
                return true;
            }
            if (cause instanceof SQLException sql) {
                int primaryCode = sql.getErrorCode() & 0xff;
                if (primaryCode == SQLiteErrorCode.SQLITE_BUSY.code
                    || primaryCode == SQLiteErrorCode.SQLITE_LOCKED.code) {
                    return true;
                }
            }
        }
        return false;
    }

    private void deliver(Notice notice) {
        Process process = null;
        try {
            process = new ProcessBuilder(helper.toString(), "deliver", notice.key(), Long.toString(notice.endAt()),
                notice.title()).redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.INHERIT)
                .start();
            if (!process.waitFor(DELIVERY_TIMEOUT_SECONDS, TimeUnit.SECONDS) || process.exitValue() != 0) {
                log.warn("macOS 原定结束通知未完成");
            }
        } catch (IOException error) {
            log.warn("无法执行 macOS 原定结束通知", error);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } finally {
            if (process != null && process.isAlive()) {
                process.destroyForcibly();
            }
        }
    }

    private record Notice(String key, String title, long endAt) {
    }
}
