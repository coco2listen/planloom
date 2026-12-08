package com.planloom.execution.service;

import com.planloom.PlanloomApplication;
import com.planloom.execution.model.dto.ExecutionRequestDTO.StartPlanItemTimerDTO;
import java.lang.reflect.Field;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.AopTestUtils;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
class ExecutionDeadlineNotificationTest {
    private static final Path DEFAULT_RELATIVE = Path.of("local", "notification", "build",
        "Planloom Notifications.app", "Contents", "MacOS", "planloom-notification");

    @Test
    void defaultHelperResolvesToRepositoryRootEvenWhenStartedFromServerDirectory(@TempDir Path temp) throws Exception {
        Path database = temp.resolve("planloom.db");
        Path cwd = Path.of("").toAbsolutePath().normalize();
        Path expectedRoot = Files.isDirectory(cwd.resolve("local").resolve("notification"))
            ? cwd
            : cwd.getParent();
        Path expectedHelper = expectedRoot.resolve(DEFAULT_RELATIVE).normalize();

        try (ConfigurableApplicationContext context = new SpringApplicationBuilder(PlanloomApplication.class)
            .profiles("test")
            .run("--spring.datasource.url=jdbc:sqlite:" + database, "--server.port=0")) {
            ExecutionDeadlineNotification notification = AopTestUtils.getTargetObject(
                context.getBean(ExecutionDeadlineNotification.class));
            Field helperField = ExecutionDeadlineNotification.class.getDeclaredField("helper");
            helperField.setAccessible(true);
            Path resolved = (Path)helperField.get(notification);
            assertThat(resolved).isEqualTo(expectedHelper);
        }
    }

    @Test
    void missingHelperLogsWarningAtStartupAndWhenDeadlinePasses(@TempDir Path temp, CapturedOutput output)
        throws Exception {
        Path database = temp.resolve("planloom.db");
        Path missingHelper = temp.resolve("missing-planloom-notification");

        try (ConfigurableApplicationContext context = new SpringApplicationBuilder(PlanloomApplication.class)
            .profiles("test")
            .run("--spring.datasource.url=jdbc:sqlite:" + database,
                "--planloom.notification.executable=" + missingHelper,
                "--server.port=0")) {
            assertThat(output.getOut())
                .contains("原定结束通知助手不可执行，到期通知将不会发送")
                .contains(missingHelper.toAbsolutePath().normalize().toString());

            JdbcTemplate db = context.getBean(JdbcTemplate.class);
            ExecutionService execution = context.getBean(ExecutionService.class);
            long now = Instant.now().toEpochMilli();
            long dayStart = now - Duration.ofHours(2).toMillis();
            long deadline = now + 800;
            db.update("""
                INSERT INTO business_day (business_date, start_at, end_at, zone_id, boundary_time,
                    day_boundary_setting_id, published_at)
                SELECT '2026-12-07', ?, ?, 'UTC', '00:00', id, ? FROM day_boundary_setting
                ORDER BY effective_from_date LIMIT 1
                """, dayStart, dayStart + Duration.ofDays(1).toMillis(), dayStart);
            Long tag = db.queryForObject("SELECT id FROM activity_tag WHERE builtin_code = 'STUDY'", Long.class);
            db.update("""
                INSERT INTO task (id, name, activity_tag_id, status, created_at, updated_at)
                VALUES (120, '通知测试任务', ?, 'TODO', ?, ?)
                """, tag, dayStart, dayStart);
            db.update("""
                INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, start_at, end_at,
                    created_at, updated_at)
                VALUES (130, '2026-12-07', 'TASK', 120, ?, ?, ?, ?, ?)
                """, tag, now - 60_000, deadline, dayStart, dayStart);

            execution.startPlanItemTimer(130L, new StartPlanItemTimerDTO(0L, null, null));
            Thread.sleep(1_500);

            assertThat(db.queryForObject("SELECT notice_used FROM plan_item WHERE id = 130", Integer.class)).isZero();
            assertThat(output.getOut())
                .contains("原定结束通知未发送，通知助手不可执行")
                .contains(missingHelper.toAbsolutePath().normalize().toString());
        }
    }

    @Test
    void startupReportsWhenMacOsNotificationPermissionIsUndetermined(@TempDir Path temp, CapturedOutput output)
        throws Exception {
        Path database = temp.resolve("planloom.db");
        Path helper = Files.writeString(temp.resolve("notify"), "#!/bin/sh\nprintf '0\\n'\n");
        assertThat(helper.toFile().setExecutable(true)).isTrue();

        try (ConfigurableApplicationContext context = new SpringApplicationBuilder(PlanloomApplication.class)
            .profiles("test")
            .run("--spring.datasource.url=jdbc:sqlite:" + database,
                "--planloom.notification.executable=" + helper,
                "--server.port=0")) {
            assertThat(context.isActive()).isTrue();
            assertThat(output.getOut()).contains("macOS 原定结束通知未授权");
        }
    }

    @Test
    void resolveHelperSupportsRepoRootServerSubdirectoryAndExplicitOverride(@TempDir Path temp) throws Exception {
        Path repo = temp.resolve("repo");
        Path server = repo.resolve("server");
        Files.createDirectories(server);
        Files.createDirectories(repo.resolve("local").resolve("notification"));
        Path expected = repo.resolve(DEFAULT_RELATIVE).normalize();

        assertThat(ExecutionDeadlineNotification.resolveHelper("", repo)).isEqualTo(expected);
        assertThat(ExecutionDeadlineNotification.resolveHelper("", server)).isEqualTo(expected);

        Files.createDirectories(expected.getParent());
        Files.writeString(expected, "#!/bin/sh\n");
        assertThat(expected.toFile().setExecutable(true)).isTrue();

        assertThat(ExecutionDeadlineNotification.resolveHelper("", repo)).isEqualTo(expected);
        assertThat(ExecutionDeadlineNotification.resolveHelper("", server)).isEqualTo(expected);
        assertThat(ExecutionDeadlineNotification.resolveHelper("/dev/null", server)).isEqualTo(Path.of("/dev/null"));

        Path standalone = temp.resolve("standalone");
        Path standaloneServer = standalone.resolve("server");
        Path standaloneHelper = standalone.resolve(DEFAULT_RELATIVE).normalize();
        Files.createDirectories(standaloneServer);
        Files.createDirectories(standaloneHelper.getParent());
        Files.writeString(standaloneHelper, "#!/bin/sh\n");
        assertThat(standaloneHelper.toFile().setExecutable(true)).isTrue();

        assertThat(ExecutionDeadlineNotification.resolveHelper("", standaloneServer)).isEqualTo(standaloneHelper);
    }
}
