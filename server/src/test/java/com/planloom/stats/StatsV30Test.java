package com.planloom.stats;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.BusinessDayService.Day;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Import(FileClockTestConfig.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class StatsV30Test {
    private static final Instant NOW = Instant.parse("2026-11-19T22:00:00Z");
    private static final long MINUTE = 60_000L;

    @TempDir
    static Path root;

    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    JdbcTemplate db;
    @Autowired
    BusinessDayService days;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("test-clock.json"),
            """
                {"mode":"FIXED","instant":"%s"}
                """.formatted(NOW));
        IsolatedWorkspace.configure(properties, home);
    }

    @Test
    void reclassifiesHistoricalFactsAndRetainsBusinessDayAndTagSemantics() throws Exception {
        Day today = days.fix(days.today());
        Day yesterday = days.fix(today.date().minusDays(1));
        days.markPublished(yesterday.date(), NOW);
        days.markPublished(today.date(), NOW);
        seed(yesterday, today);

        JsonNode all = stats("DAY", yesterday.date(), "GOAL", "ALL");
        assertMeasures(all, 5400, 90L, 1);
        assertThat(all.path("measures").path("plannedActualSeconds").asLong()).isEqualTo(3600);
        assertThat(all.path("measures").path("unplannedActualSeconds").asLong()).isEqualTo(1800);
        assertThat(all.path("measures").path("recordedSegmentCount").asLong()).isEqualTo(2);
        assertThat(all.path("measures").path("recordedDateCount").asLong()).isEqualTo(1);
        assertThat(all.path("breakdown").path("overlapSeconds").asLong()).isZero();
        assertThat(all.path("buckets").path(0).path("actualSeconds").asLong()).isEqualTo(1800);
        assertThat(all.path("buckets").get(all.path("buckets").size() - 1).path("actualSeconds").asLong())
            .isEqualTo(3600);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "101"), 5400, 90L, 1);
        JsonNode phase = stats("DAY", yesterday.date(), "PHASE", "111");
        assertMeasures(phase, 5400, 90L, 1);
        assertThat(phase.path("filter").path("ref").path("type").asString()).isEqualTo("PHASE");
        assertThat(phase.path("breakdown").path("items").path(0).path("category").path("kind").asString())
            .isEqualTo("PHASE");
        assertMeasures(stats("DAY", yesterday.date(), "PHASE", "112"), 0, 0L, 0);

        assertMeasures(stats("DAY", yesterday.date(), "ACTIVITY_TAG", tag("STUDY")), 3600, 90L, 0);
        assertMeasures(stats("DAY", yesterday.date(), "ACTIVITY_TAG", tag("REST")), 1800, 0L, 1);
        assertMeasures(stats("DAY", yesterday.date(), "ACTIVITY_TAG", "ALL"), 5400, 90L, 1);
        send(patch("/api/tasks/121").contentType(MediaType.APPLICATION_JSON).content("{\"phaseId\":\"112\"}"));
        assertMeasures(stats("DAY", yesterday.date(), "PHASE", "111"), 0, 0L, 0);
        assertMeasures(stats("DAY", yesterday.date(), "PHASE", "112"), 5400, 90L, 1);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "101"), 0, 0L, 0);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "102"), 5400, 90L, 1);

        db.update("UPDATE phase SET goal_id = 103 WHERE id = 112");
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "102"), 0, 0L, 0);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "103"), 5400, 90L, 1);
        assertMeasures(stats("DAY", yesterday.date(), "PHASE", "112"), 5400, 90L, 1);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "ALL"), 5400, 90L, 1);

        JsonNode zero = stats("DAY", today.date(), "PHASE", "111");
        assertMeasures(zero, 0, 0L, 0);
        assertThat(zero.path("measures").path("recordedSegmentCount").asLong()).isEqualTo(1);
        assertThat(zero.path("buckets").path(0).path("actualSeconds").isIntegralNumber()).isTrue();
        assertThat(zero.path("buckets").path(0).path("actualSeconds").asLong()).isZero();
        assertThat(zero.path("runningSegment").path("businessDate").asString()).isEqualTo(today.date().toString());
        JsonNode missing = stats("DAY", today.date(), "PHASE", "112");
        assertThat(missing.path("measures").path("recordedSegmentCount").asLong()).isZero();
        assertThat(missing.path("buckets").path(0).path("actualSeconds").isNull()).isTrue();
        JsonNode yesterdayTrend = missing.path("trend").path("points").get(12);
        assertThat(yesterdayTrend.path("actualSeconds").asLong()).isEqualTo(5400);
        assertThat(yesterdayTrend.path("plannedMinutes").asLong()).isEqualTo(90);

        JsonNode unpublished = stats("DAY", yesterday.date().minusDays(1), "PHASE", "ALL");
        assertMeasures(unpublished, 0, null, 0);
        JsonNode week = stats("WEEK", today.date(), "PHASE", "ALL");
        assertMeasures(week, 5400, 90L, 1);
        assertThat(week.path("trend").path("points").size()).isEqualTo(8);
        JsonNode month = stats("MONTH", today.date(), "PHASE", "ALL");
        assertMeasures(month, 5400, 90L, 1);
        assertThat(month.path("measures").path("recordedDateCount").asLong()).isEqualTo(2);
        assertThat(month.path("buckets").valueStream().filter(bucket -> bucket.path("beyondAsOf").asBoolean())
            .map(bucket -> bucket.path("actualSeconds").isNull() && bucket.path("plannedMinutes").isNull()).toList())
            .isNotEmpty().containsOnly(true);

        send(patch("/api/tasks/121").contentType(MediaType.APPLICATION_JSON).content("{\"phaseId\":null}"));
        assertMeasures(stats("DAY", yesterday.date(), "PHASE", "UNASSIGNED"), 5400, 90L, 1);
        assertMeasures(stats("DAY", yesterday.date(), "GOAL", "UNASSIGNED"), 5400, 90L, 1);
    }

    private void seed(Day yesterday, Day today) {
        db.update("""
            INSERT INTO goal (id, name, created_at, updated_at)
            VALUES (101, '目标一', 0, 0), (102, '目标二', 0, 0), (103, '目标三', 0, 0)
            """);
        db.update("""
            INSERT INTO phase (id, goal_id, name, created_at, updated_at)
            VALUES (111, 101, '阶段一', 0, 0), (112, 102, '阶段二', 0, 0)
            """);
        db.update(
            """
                INSERT INTO task (id, phase_id, name, activity_tag_id, status, completed_business_date, created_at, updated_at)
                VALUES (121, 111, '已完成', ?, 'COMPLETED', ?, 0, 0), (122, 111, '进行中', ?, 'TODO', NULL, 0, 0)
                """,
            tag("REST"), yesterday.date().toString(), tag("STUDY"));
        long start = yesterday.start().plus(Duration.ofHours(8)).toEpochMilli();
        db.update("""
            INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, start_at, end_at,
                created_at, updated_at)
            VALUES (131, ?, 'TASK', 121, ?, ?, ?, 0, 0)
            """, yesterday.date().toString(), tag("STUDY"), start, start + 90 * MINUTE);
        activity(141, yesterday, 121, "REST", null);
        activity(142, yesterday, 121, "REST", NOW.toEpochMilli());
        activity(143, today, 122, "STUDY", null);
        long overnight = yesterday.end().minus(Duration.ofMinutes(15)).toEpochMilli();
        segment(151, yesterday, 131L, null, overnight, overnight + 60 * MINUTE, false);
        long earlier = yesterday.start().plus(Duration.ofHours(1)).toEpochMilli();
        segment(152, yesterday, null, 141L, earlier, earlier + 30 * MINUTE, false);
        segment(153, yesterday, null, 142L, earlier + 60 * MINUTE, earlier + 90 * MINUTE, false);
        segment(154, yesterday, null, 141L, earlier + 120 * MINUTE, earlier + 150 * MINUTE, true);
        long shortSegment = today.start().plus(Duration.ofHours(1)).toEpochMilli();
        segment(155, today, null, 143L, shortSegment, shortSegment + 300, false);
        segment(156, today, null, 143L, NOW.toEpochMilli(), null, false);
    }

    private void activity(long id, Day day, long task, String code, Long voidedAt) {
        db.update("""
            INSERT INTO unplanned_activity (id, business_date, name, task_id, activity_tag_id, voided_at,
                created_at, updated_at)
            VALUES (?, ?, '计划外活动', ?, ?, ?, 0, 0)
            """, id, day.date().toString(), task, tag(code), voidedAt);
    }

    private void segment(long id, Day day, Long item, Long activity, long start, Long end, boolean voided) {
        db.update("""
            INSERT INTO execution_segment (id, business_date, plan_item_id, unplanned_activity_id, started_at, ended_at,
                voided_at, void_source, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)
            """, id, day.date().toString(), item, activity, start, end, voided ? NOW.toEpochMilli() : null,
            voided ? "SELF" : null);
    }

    private String tag(String code) {
        return db.queryForObject("SELECT id FROM activity_tag WHERE builtin_code = ?", String.class, code);
    }

    private JsonNode stats(String period, LocalDate date, String dimension, String filter) throws Exception {
        return send(get("/api/stats").param("period", period).param("anchor", date.toString())
            .param("dimension", dimension).param("filter", filter));
    }

    private JsonNode send(MockHttpServletRequestBuilder request) throws Exception {
        byte[] body = mvc.perform(request.header("Host", "localhost").header("X-Planloom-Request", "1"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        return json.readTree(body).path("data");
    }

    private static void assertMeasures(JsonNode stats, long actual, Long planned, long completed) {
        JsonNode view = stats.path("measures");
        assertThat(List.of(view.path("totalActualSeconds").asLong(), view.path("confirmedTaskCount").asLong()))
            .containsExactly(actual, completed);
        if (planned == null) {
            assertThat(view.path("plannedMinutes").isNull()).isTrue();
        } else {
            assertThat(view.path("plannedMinutes").asLong()).isEqualTo(planned);
        }
    }
}
