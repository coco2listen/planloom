package com.planloom.execution.service.impl;

import com.planloom.config.LocalEnvironment;
import com.planloom.config.WorkspaceDataSource;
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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.sqlite.SQLiteErrorCode;

/**
 * 本地服务在连续走时期间检查原定结束边界，并委托已安装的 macOS 通知应用送达。
 *
 * @author silas
 * @since 2026-12-02
 */
@Component
@EnableScheduling
@Slf4j
public class ExecutionDeadlineNotification {
    /** 相邻检查的最大间隔，跳过服务停顿或测试时钟跳过的区间。 */
    private static final long MAX_TICK_GAP_MILLIS = 1_500;
    /** 已到点的系统通知请求允许占用的最长时间。 */
    private static final long DELIVERY_TIMEOUT_SECONDS = 2;

    private final WorkspaceDataSource database;
    private final Clock clock;
    private final Path helper;
    private final ExecutionSegmentMapper segments;
    private final UnplannedActivityMapper activities;
    private final DayPlanItemLookupService items;
    private final TransactionTemplate transaction;
    private long lastTick = Long.MIN_VALUE;
    private long checkedThrough = Long.MIN_VALUE;

    public ExecutionDeadlineNotification(LocalEnvironment local, WorkspaceDataSource database, Clock clock,
        ExecutionSegmentMapper segments, UnplannedActivityMapper activities, DayPlanItemLookupService items,
        PlatformTransactionManager transactions) {

        this.database = database;
        this.clock = clock;
        this.segments = segments;
        this.activities = activities;
        this.items = items;
        this.helper = local.home().resolve("local/Planloom Notifications.app/Contents/MacOS/planloom-notification");
        this.transaction = new TransactionTemplate(transactions);
    }

    /** 仅在已安装的通知入口和规划空间可用时观察边界。 */
    @Scheduled(fixedDelay = 400)
    public void check() {
        if (!Files.isExecutable(helper) || !database.available()) {
            lastTick = Long.MIN_VALUE;
            checkedThrough = Long.MIN_VALUE;
            return;
        }
        long now = clock.millis();
        long previous = lastTick;
        lastTick = now;
        if (previous == Long.MIN_VALUE || now < previous || now - previous > MAX_TICK_GAP_MILLIS) {
            checkedThrough = now;
            log.trace("原定结束通知检查完成 {} {}", now, 0);
            return;
        }
        long after = checkedThrough;
        if (now == after) {
            return;
        }
        List<Notice> claimed;
        try {
            claimed =
                database.withShortConnectionWait(() -> transaction.execute(status -> claimDueNotices(after, now)));
        } catch (RuntimeException failure) {
            if (contention(failure)) {
                log.trace("原定结束通知等待数据库 {}", now);
                return;
            }
            checkedThrough = now;
            throw failure;
        }
        checkedThrough = now;
        for (Notice notice : claimed) {
            Thread.startVirtualThread(() -> deliver(notice));
        }
        log.trace("原定结束通知检查完成 {} {}", now, claimed.size());
    }

    private List<Notice> claimDueNotices(long after, long now) {
        List<Notice> claimed = new ArrayList<>();
        for (ExecutionSegment segment : segments.dueTimerDeadlines(after, now)) {
            Notice notice = notice(segment);
            if (notice != null && segments.claimDeadlineNotice(notice.key()) == 1) {
                claimed.add(notice);
            }
        }
        return claimed;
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

    private Notice notice(ExecutionSegment segment) {
        long endAt = segment.getTimerDeadlineAt();
        if (segment.getPlanItemId() != null) {
            return items.currentItem(segment.getPlanItemId()).filter(item -> item.title() != null)
                .map(item -> new Notice("plan-" + item.id(), item.title(), endAt)).orElse(null);
        }
        UnplannedActivity activity = activities.selectById(segment.getUnplannedActivityId());
        return activity == null ? null : new Notice("schedule-" + activity.getId(), activity.getName(), endAt);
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

    /**
     * 某个执行对象在原定结束时刻的通知内容。
     *
     * @author silas
     * @since 2026-12-02
     */
    private record Notice(String key, String title, long endAt) {
    }
}
