package com.planloom.snapshot.service.impl;

import com.planloom.config.LocalEnvironment;
import com.planloom.config.RoutingDataSource;
import com.planloom.snapshot.service.SnapshotService;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * 将已启用规划空间的服务启停接入普通快照生成流程，并记录供 CLI 读回的结果。
 *
 * @author silas
 * @since 2026-11-21
 */
@Component
@RequiredArgsConstructor
@Slf4j
class SnapshotLifecycle {
    private static final String RECEIPT = "runtime-snapshot.json";

    private final SnapshotService snapshots;
    private final RoutingDataSource routing;
    private final LocalEnvironment local;
    private final ObjectMapper json;
    private boolean ready;

    @EventListener(ApplicationReadyEvent.class)
    synchronized void start() {
        ready = true;
        boolean initialized = routing.available();
        receipt("START", initialized ? outcome(snapshots.refreshOnStartup()) : "SKIPPED");
    }

    @PreDestroy
    synchronized void stop() {
        // Spring 先停止 Web 服务，再销毁 Bean。此时数据源仍由生成服务持有。
        if (ready) {
            boolean initialized = routing.available();
            receipt("STOP", initialized ? outcome(snapshots.refreshAfterCommit()) : "SKIPPED");
        }
    }

    private static String outcome(boolean published) {
        return published ? "PUBLISHED" : "FAILED";
    }

    private void receipt(String phase, String result) {
        try {
            LocalEnvironment.writeAtomically(local.home().resolve(RECEIPT), json.writeValueAsBytes(
                new Receipt(ProcessHandle.current().pid(), phase, result)));
        } catch (IOException | RuntimeException e) {
            log.warn("无法记录启停快照结果");
        }
    }

    private record Receipt(long pid, String phase, String result) {
    }
}
