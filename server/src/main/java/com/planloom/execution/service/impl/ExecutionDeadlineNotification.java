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
import java.time.Clock;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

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
    private final TransactionTemplate read;
    private long previous = Long.MIN_VALUE;

    public ExecutionDeadlineNotification(LocalEnvironment local, WorkspaceDataSource database, Clock clock,
        ExecutionSegmentMapper segments, UnplannedActivityMapper activities, DayPlanItemLookupService items,
        PlatformTransactionManager transactions) {

        this.database = database;
        this.clock = clock;
        this.segments = segments;
        this.activities = activities;
        this.items = items;
        this.helper = local.home().resolve("local/Planloom Notifications.app/Contents/MacOS/planloom-notification");
        this.read = new TransactionTemplate(transactions);
        this.read.setReadOnly(true);
    }

    /** 仅在已安装的通知入口和规划空间可用时观察边界。 */
    @Scheduled(fixedDelay = 400)
    public void check() {
        if (!Files.isExecutable(helper) || !database.available()) {
            previous = Long.MIN_VALUE;
            return;
        }
        long now = clock.millis();
        long after = previous;
        if (now == after) {
            return;
        }
        previous = now;
        if (after == Long.MIN_VALUE || now < after || now - after > MAX_TICK_GAP_MILLIS) {
            log.trace("原定结束通知检查完成 {} {}", now, 0);
            return;
        }
        List<Notice> due = read.execute(status -> dueNotices(after, now));
        int claimed = 0;
        for (Notice notice : due) {
            if (segments.claimDeadlineNotice(notice.key()) == 1) {
                claimed++;
                Thread.startVirtualThread(() -> deliver(notice));
            }
        }
        log.trace("原定结束通知检查完成 {} {}", now, claimed);
    }

    private List<Notice> dueNotices(long after, long now) {
        return segments.dueTimerDeadlines(after, now).stream()
            .map(this::notice)
            .filter(Objects::nonNull)
            .toList();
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
