package com.planloom.snapshot;

import static org.assertj.core.api.Assertions.assertThat;

import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.enums.SetupStatus;
import com.planloom.setup.service.SetupService;
import com.planloom.snapshot.mapper.SnapshotStateMapper;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import com.planloom.snapshot.model.vo.SnapshotStatusVO;
import com.planloom.snapshot.service.SnapshotService;
import com.planloom.snapshot.service.SnapshotStateService;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 验证快照失效与调用方业务事务的提交、回滚，以及两类原因叠加。
 *
 * @author silas
 * @since 2026-11-21
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class SnapshotStateTransactionTest {
    @TempDir
    static Path directory;
    @Autowired
    SetupService setup;
    @Autowired
    SnapshotService snapshots;
    @Autowired
    SnapshotStateService state;
    @Autowired
    SnapshotStateMapper mapper;
    @Autowired
    PlatformTransactionManager transactions;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Path home = Files.createDirectory(directory.resolve("app"));
        Files.writeString(home.resolve("config.json"), """
            {"port":18109}
            """);
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-19T04:00:00Z"}
            """);
        registry.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void invalidationJoinsWriteTransactionAndKeepsBothCauses() throws Exception {
        setup.start(new StartSetupDTO("04:00", directory.resolve("workspace").toString(), "快照联验", "UTC"));
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (setup.state().status() == SetupStatus.IN_PROGRESS && System.nanoTime() < deadline) {
            Thread.sleep(Duration.ofMillis(25));
        }
        snapshots.generate();
        TransactionTemplate write = new TransactionTemplate(transactions);
        Instant deletionAt = Instant.parse("2026-11-19T04:02:00Z");
        Instant excludedAt = Instant.parse("2026-11-19T04:01:00Z");
        write.executeWithoutResult(transaction -> {
            state.markStale(SnapshotStaleCause.PERMANENT_DELETION, deletionAt);
            transaction.setRollbackOnly();
        });
        String rolledBack = observe();
        write.executeWithoutResult(transaction -> state.markStale(SnapshotStaleCause.PERMANENT_DELETION, deletionAt));
        String deleted = observe();
        write.executeWithoutResult(transaction -> state.markStale(SnapshotStaleCause.NOTES_EXCLUDED, excludedAt));
        String excluded = observe();

        String observations = "回滚后：" + rolledBack + "\n删除后：" + deleted + "\n关闭备注后：" + excluded + "\n";
        try (InputStream expected = new ClassPathResource("expect/snapshot-invalidation.snap").getInputStream()) {
            assertThat(observations).isEqualTo(new String(expected.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    private String observe() {
        SnapshotStatusVO snapshot = snapshots.status();
        return snapshot.fileState() + " " + snapshot.staleCauses() + " " + snapshot.staleSinceAt() + " 序号 "
            + mapper.selectById(1L).getInvalidationSeq();
    }
}
