package com.planloom.snapshot.service;

import com.planloom.config.RoutingDataSource;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 处理事务提交后的业务变更和到达业务日界时的 HTML 快照刷新。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@EnableScheduling
@RequiredArgsConstructor
@Slf4j
public class SnapshotRefresh {
    /** 检查业务时钟的间隔，同时适用于测试 profile 下的时钟推进。 */
    private static final long POLL_MILLIS = 250L;
    /** 正式计划最后一次修改后的合并等待时间。 */
    private static final long PLAN_QUIET_NANOS = TimeUnit.MILLISECONDS.toNanos(500L);

    private final RoutingDataSource routing;
    private final BusinessDayService days;
    private final SnapshotService snapshots;
    private final Clock clock;
    private final AtomicReference<Long> lastPlanChange = new AtomicReference<>();
    private Day observedDay;

    /** 正式计划发布提交后刷新。 */
    public void planPublished() {
        snapshots.refreshAfterCommit();
    }

    /** 正式计划项变更提交后，等待短时间以合并连续修改。 */
    public void planChanged() {
        lastPlanChange.getAndUpdate(previous -> System.nanoTime());
    }

    /**
     * 复盘确认提交后，仅在确认日期属于当时的快照窗口时刷新。
     *
     * @param date 确认复盘的业务日期
     * @param confirmedAt 首次确认时刻
     */
    public void reviewConfirmed(LocalDate date, Instant confirmedAt) {
        LocalDate today;
        try {
            today = days.currentDate(confirmedAt);
        } catch (RuntimeException failure) {
            log.warn("复盘确认已提交，无法核实 HTML 快照窗口");
            return;
        }
        if (!date.isBefore(SnapshotContentService.firstDate(today)) && !date.isAfter(today)) {
            snapshots.refreshAfterCommit();
        }
    }

    @Scheduled(fixedDelay = POLL_MILLIS)
    void refreshIfDue() {
        if (!routing.available()) {
            observedDay = null;
            return;
        }
        boolean businessDayChanged = businessDayChanged(clock.instant());
        if (planRefreshDue() || businessDayChanged) {
            snapshots.refreshAfterCommit();
        }
    }

    private boolean planRefreshDue() {
        Long lastChange = lastPlanChange.get();
        return lastChange != null && System.nanoTime() - lastChange >= PLAN_QUIET_NANOS
            && lastPlanChange.compareAndSet(lastChange, null);
    }

    private boolean businessDayChanged(Instant now) {
        // 新配置只从未来业务日开始生效，因此当前区间内无须反复读取 SQLite。
        if (observedDay != null && !now.isBefore(observedDay.start()) && now.isBefore(observedDay.end())) {
            return false;
        }
        Day previous = observedDay;
        observedDay = days.day(days.currentDate(now));
        return previous != null && !previous.date().equals(observedDay.date());
    }
}
