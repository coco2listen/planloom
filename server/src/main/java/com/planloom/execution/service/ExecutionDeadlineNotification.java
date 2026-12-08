package com.planloom.execution.service;

import cn.hutool.extra.spring.SpringUtil;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.service.DayPlanItemLookupService;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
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
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.sqlite.SQLiteErrorCode;

@Component
@Slf4j
public class ExecutionDeadlineNotification {
    private static final long MAX_LATENESS_MILLIS = 2_000;
    private static final long CONTENTION_RETRY_MILLIS = 100;
    private static final long DELIVERY_TIMEOUT_SECONDS = 2;
    private static final Path DEFAULT_HELPER_RELATIVE = Path.of("local", "notification", "build",
        "Planloom Notifications.app", "Contents", "MacOS", "planloom-notification");
    private static final Path NOTIFICATION_SOURCE_DIR = Path.of("local", "notification");

    private final Clock clock;
    private final Path helper;
    private final TaskScheduler scheduler;
    private final ExecutionSegmentMapper segments;
    private final UnplannedActivityMapper activities;
    private final DayPlanItemLookupService items;

    public ExecutionDeadlineNotification(Clock clock, TaskScheduler scheduler,
        ExecutionSegmentMapper segments, UnplannedActivityMapper activities,
        DayPlanItemLookupService items,
        @Value("${planloom.notification.executable:}") String configuredHelper) {
        this.clock = clock;
        this.scheduler = scheduler;
        this.segments = segments;
        this.activities = activities;
        this.items = items;
        this.helper = resolveHelper(configuredHelper, Path.of("").toAbsolutePath().normalize());
    }

    static Path resolveHelper(String configuredHelper, Path workingDirectory) {
        Path base = workingDirectory.toAbsolutePath().normalize();
        if (configuredHelper != null && !configuredHelper.isBlank()) {
            return base.resolve(configuredHelper.trim()).normalize();
        }
        Path direct = base.resolve(DEFAULT_HELPER_RELATIVE).normalize();
        if (Files.isExecutable(direct)) {
            return direct;
        }
        Path parent = base.getParent();
        if (parent != null) {
            Path parentCandidate = parent.resolve(DEFAULT_HELPER_RELATIVE).normalize();
            if (Files.isExecutable(parentCandidate)) {
                return parentCandidate;
            }
            if (!Files.isDirectory(base.resolve(NOTIFICATION_SOURCE_DIR))
                && Files.isDirectory(parent.resolve(NOTIFICATION_SOURCE_DIR))) {
                return parentCandidate;
            }
        }
        return direct;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void restoreFutureDeadline() {
        if (!Files.isExecutable(helper)) {
            log.warn("原定结束通知助手不可执行，到期通知将不会发送: {}", helper);
        }
        long now = clock.millis();
        ExecutionSegment running = segments.selectOne(Wrappers.<ExecutionSegment>query()
            .isNull("ended_at")
            .isNull("voided_at")
            .gt("timer_deadline_at", now));
        if (running != null) {
            scheduleDeadline(running.getId(), running.getTimerDeadlineAt());
        }
        if (Files.isExecutable(helper)) {
            checkAuthorization();
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void scheduleCommittedDeadline(ExecutionService.ExecutionTimerStarted event) {
        scheduleDeadline(event.segmentId(), event.deadlineAt());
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
        if (remaining < -MAX_LATENESS_MILLIS) {
            log.info("已错过原定结束通知时限，执行时段 {}", id);
            return;
        }
        if (!Files.isExecutable(helper)) {
            log.warn("原定结束通知未发送，通知助手不可执行: {}", helper);
            return;
        }
        Notice claimed;
        try {
            claimed = SpringUtil.getBean(ExecutionDeadlineNotification.class).claim(id, deadline);
        } catch (RuntimeException failure) {
            if (!contention(failure)) {
                log.warn("无法领取原定结束通知机会", failure);
                return;
            }
            if (clock.millis() + CONTENTION_RETRY_MILLIS <= deadline + MAX_LATENESS_MILLIS) {
                Instant retryAt = scheduler.getClock().instant().plusMillis(CONTENTION_RETRY_MILLIS);
                schedule(() -> atDeadline(id, deadline), retryAt);
            } else {
                log.info("数据库争用，已错过原定结束通知重试时限，执行时段 {}", id);
            }
            return;
        }
        if (claimed != null) {
            Thread.startVirtualThread(() -> deliver(claimed));
        }
    }

    @Transactional(rollbackFor = RuntimeException.class)
    public Notice claim(long id, long deadline) {
        if (clock.millis() - deadline > MAX_LATENESS_MILLIS) {
            log.info("领取时已错过原定结束通知时限，执行时段 {}", id);
            return null;
        }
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
            return items.claimDeadlineNotice(planId) ? new Notice("plan-" + planId, title, deadline) : null;
        }
        Long activityId = segment.getUnplannedActivityId();
        UnplannedActivity activity = activities.selectById(activityId);
        if (activity == null) {
            return null;
        }
        int claimed = activities.update(Wrappers.<UnplannedActivity>update()
            .eq("id", activityId).eq("notice_used", false).set("notice_used", true));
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

    private void checkAuthorization() {
        Process process = null;
        try {
            process = new ProcessBuilder(helper.toString(), "status")
                .redirectError(ProcessBuilder.Redirect.INHERIT)
                .start();
            if (!process.waitFor(DELIVERY_TIMEOUT_SECONDS, TimeUnit.SECONDS) || process.exitValue() != 0) {
                log.warn("无法读取 macOS 原定结束通知权限");
                return;
            }
            String status = new String(process.getInputStream().readNBytes(16), StandardCharsets.UTF_8).strip();
            switch (status) {
                case "0" -> log.warn("macOS 原定结束通知未授权，请打开 Planloom 通知助手以请求权限");
                case "1" -> log.warn("macOS 原定结束通知权限被拒绝，请在系统设置中允许 Planloom 通知");
                case "2" -> { }
                default -> log.warn("无法识别 macOS 原定结束通知助手返回的权限状态");
            }
        } catch (IOException error) {
            log.warn("无法读取 macOS 原定结束通知权限", error);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } finally {
            if (process != null && process.isAlive()) {
                process.destroyForcibly();
            }
        }
    }

    private void deliver(Notice notice) {
        if (clock.millis() - notice.endAt() > MAX_LATENESS_MILLIS) {
            log.info("已错过原定结束通知投递时限: {}", notice.key());
            return;
        }
        Process process = null;
        try {
            process = new ProcessBuilder(helper.toString(), "deliver", notice.key(), Long.toString(notice.endAt()),
                notice.title()).redirectOutput(ProcessBuilder.Redirect.DISCARD)
                .redirectError(ProcessBuilder.Redirect.INHERIT)
                .start();
            if (!process.waitFor(DELIVERY_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                log.warn("macOS 原定结束通知助手响应超时: {}", notice.key());
                return;
            }
            int result = process.exitValue();
            switch (result) {
                case 0 -> log.info("原定结束通知已提交给 macOS: {}", notice.key());
                case 10 -> log.warn("macOS 原定结束通知未授权，请打开 Planloom 通知助手以请求权限: {}", notice.key());
                case 11 -> log.warn("macOS 原定结束通知权限被拒绝，请在系统设置中允许 Planloom 通知: {}", notice.key());
                case 12 -> log.info("macOS 原定结束通知已跳过，超过投递时限或截止时处于睡眠: {}", notice.key());
                case 13 -> log.warn("macOS 原定结束通知权限状态不支持投递: {}", notice.key());
                default -> log.warn("macOS 原定结束通知助手执行失败，退出码 {}: {}", result, notice.key());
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

    public record Notice(String key, String title, long endAt) {
    }
}
