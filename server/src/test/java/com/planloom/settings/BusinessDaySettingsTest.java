package com.planloom.settings;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import com.planloom.settings.model.entity.GlobalSetting;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.settings.service.GlobalSettingService;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Import(FileClockTestConfig.class)
@ActiveProfiles("test")
@AutoConfigureMockMvc
class BusinessDaySettingsTest {
    private static final String SETTINGS = "/api/settings/business-day";
    private static final LocalDate TODAY = LocalDate.parse("2026-11-21");
    private static final LocalDate TOMORROW = TODAY.plusDays(1);
    private static final LocalDate DAY_AFTER_TOMORROW = TOMORROW.plusDays(1);
    private static final long PUBLISHED_AT = millis("2026-11-21T10:00:00Z");

    @TempDir
    static Path home;

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcClient sql;
    @Autowired
    private BusinessDayService days;
    @Autowired
    private GlobalSettingService settings;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-21T10:00:00Z"}
            """);
        IsolatedWorkspace.configure(registry, home);
    }

    @Test
    void settingsChangeNextDayAndKeepFuturePlanTimesAndPastIntervals() throws Exception {
        mvc.perform(get(SETTINGS).header("Host", "localhost").header("X-Planloom-Request", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.configuration.zoneId").value(ZoneId.systemDefault().getId()))
            .andExpect(jsonPath("$.data.configuration.boundaryTime").value("00:00"));
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "00:00");
        update("UTC", "04:00")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.configuration.effectiveFromDate").value(TOMORROW.toString()))
            .andExpect(jsonPath("$.data.currentBusinessDay.durationMinutes").value(1440))
            .andExpect(jsonPath("$.data.nextBusinessDay.durationMinutes").value(1680));
        update("UTC", "00:00").andExpect(status().isOk());

        BusinessDayService.Day yesterday = days.fix(TODAY.minusDays(1));
        BusinessDayService.Day today = days.fix(TODAY);
        days.fix(TOMORROW);
        days.markPublished(TOMORROW, Instant.ofEpochMilli(PUBLISHED_AT));
        createPlanItem(-1, "2026-11-22T16:00:00Z", "2026-11-23T02:00:00Z");
        createPlanItem(-2, "2026-11-22T23:00:00Z", "2026-11-23T01:00:00Z");
        assertReassignmentRollsBack();

        update("Asia/Tokyo", "02:00")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.configuration.zoneId").value("Asia/Tokyo"))
            .andExpect(jsonPath("$.data.configuration.effectiveFromDate").value(TOMORROW.toString()))
            .andExpect(jsonPath("$.data.currentBusinessDay.durationMinutes").value(1440))
            .andExpect(jsonPath("$.data.nextBusinessDay.durationMinutes").value(1020));

        assertThat(days.day(yesterday.date())).isEqualTo(yesterday);
        assertThat(days.day(today.date())).isEqualTo(today);
        assertThat(days.day(TOMORROW).start()).isEqualTo(today.end());
        assertThat(days.day(TOMORROW).end()).isEqualTo(days.day(DAY_AFTER_TOMORROW).start());
        assertThat(days.currentDate(Instant.parse("2026-11-22T17:00:00Z"))).isEqualTo(DAY_AFTER_TOMORROW);
        assertThat(planItems()).containsExactly(
            new PlanItem(-1, TOMORROW.toString(), millis("2026-11-22T16:00:00Z"), millis("2026-11-23T02:00:00Z")),
            new PlanItem(-2, DAY_AFTER_TOMORROW.toString(), millis("2026-11-22T23:00:00Z"),
                millis("2026-11-23T01:00:00Z")));
        assertThat(days.day(DAY_AFTER_TOMORROW).published()).isTrue();
        assertThat(sql.sql("SELECT published_at FROM business_day WHERE business_date = ?")
            .param(DAY_AFTER_TOMORROW.toString()).query(Long.class).single()).isEqualTo(PUBLISHED_AT);

        update("UTC", "03:00").andExpect(status().isOk());
        update("UTC", "03:00").andExpect(status().isOk());
        assertThat(days.day(today.date())).isEqualTo(today);
        assertThat(days.day(TOMORROW).end()).isEqualTo(Instant.parse("2026-11-23T03:00:00Z"));
        assertThat(planItems()).extracting(PlanItem::businessDate).containsOnly(TOMORROW.toString());
        assertThat(sql.sql("SELECT COUNT(*) FROM day_boundary_setting").query(Integer.class).single()).isEqualTo(2);

        update("UTC", "00:00").andExpect(status().isOk());
        LocalDate lastFixed = DAY_AFTER_TOMORROW.plusDays(2);
        days.fix(lastFixed);
        Instant originalLastStart = days.day(lastFixed).start();
        sql.sql("""
            INSERT INTO day_boundary_setting (effective_from_date, boundary_time, zone_id, created_at)
            VALUES (?, '01:00', 'UTC', ?)
            """).params(lastFixed.plusDays(1).toString(), PUBLISHED_AT).update();
        update("America/Los_Angeles", "16:00")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.nextBusinessDay.durationMinutes").value(2880));
        assertThat(days.day(lastFixed).start()).isEqualTo(originalLastStart.plusSeconds(86400));
        assertThat(days.day(lastFixed.minusDays(1)).end()).isEqualTo(days.day(lastFixed).start());
        assertThat(sql.sql("SELECT COUNT(*) FROM day_boundary_setting").query(Integer.class).single()).isEqualTo(2);
        update("UTC", "00:00").andExpect(status().isOk());
        assertThat(days.day(lastFixed).start()).isEqualTo(originalLastStart);

        update("America/Los_Angeles", "02:00").andExpect(status().isOk());
        LocalDate spring = LocalDate.parse("2027-03-14");
        assertThat(days.day(spring).start()).isEqualTo(Instant.parse("2027-03-14T10:00:00Z"));
        assertThat(days.day(spring.minusDays(1)).end()).isEqualTo(days.day(spring).start());
        mvc.perform(get(SETTINGS).header("Host", "localhost").header("X-Planloom-Request", "1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.configuration").exists())
            .andExpect(jsonPath("$.data.lastSaved").doesNotExist());
    }

    @Test
    void singletonConfigurationStartsWithDefaultsAndUpdatesOnlyRequestedDomain() {
        GlobalSetting defaults = settings.read();
        assertThat(defaults.getSetupCompletedAt()).isEqualTo(PUBLISHED_AT);
        assertThat(defaults.getFocusMinutes()).isEqualTo(50);
        assertThat(defaults.getRestMinutes()).isEqualTo(10);
        assertThat(defaults.getResearchAdviceEnabled()).isFalse();
        assertThat(defaults.repetitionIntervals()).containsExactly(1, 3, 7, 14, 30);

        settings.updateRepetitionIntervals(List.of(2, 4, 8, 16, 32));
        settings.updateResearchAdvice(true);
        settings.updateFocusCycle(40, 5);
        GlobalSetting saved = settings.read();
        assertThat(saved.getSetupCompletedAt()).isEqualTo(defaults.getSetupCompletedAt());
        assertThat(saved.getFocusMinutes()).isEqualTo(40);
        assertThat(saved.getRestMinutes()).isEqualTo(5);
        assertThat(saved.getResearchAdviceEnabled()).isTrue();
        assertThat(saved.repetitionIntervals()).containsExactly(2, 4, 8, 16, 32);
    }

    private void assertReassignmentRollsBack() throws Exception {
        List<PlanItem> originalItems = planItems();
        BusinessDayService.Day originalTomorrow = days.day(TOMORROW);
        sql.sql("""
            CREATE TRIGGER reject_test_plan_date BEFORE UPDATE OF business_date ON plan_item
            WHEN OLD.id = -2
            BEGIN SELECT RAISE(ABORT, 'TEST_PLAN_DATE_REJECTED'); END
            """).update();
        try {
            update("Asia/Tokyo", "02:00").andExpect(status().isInternalServerError());
            assertThat(planItems()).isEqualTo(originalItems);
            assertThat(days.day(TOMORROW)).isEqualTo(originalTomorrow);
            assertThat(days.day(DAY_AFTER_TOMORROW).published()).isFalse();
        } finally {
            sql.sql("DROP TRIGGER reject_test_plan_date").update();
        }
    }

    private ResultActions update(String zone, String boundary) throws Exception {
        return mvc.perform(put(SETTINGS)
            .header("Host", "localhost").header("X-Planloom-Request", "1")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"zoneId":"%s","boundaryTime":"%s"}
                """.formatted(zone, boundary)));
    }

    private void createPlanItem(long id, String start, String end) {
        sql.sql("""
            INSERT INTO plan_item (id, business_date, kind, activity_tag_id, start_at, end_at, life_title,
                created_at, updated_at)
            SELECT ?, ?, 'LIFE', id, ?, ?, '测试计划', ?, ? FROM activity_tag WHERE builtin_code = 'FREE'
            """).params(id, TOMORROW.toString(), millis(start), millis(end), PUBLISHED_AT, PUBLISHED_AT).update();
    }

    private List<PlanItem> planItems() {
        return sql.sql("SELECT id, business_date, start_at, end_at FROM plan_item ORDER BY id DESC")
            .query((row, index) -> new PlanItem(row.getLong(1), row.getString(2), row.getLong(3), row.getLong(4)))
            .list();
    }

    private static long millis(String time) {
        return Instant.parse(time).toEpochMilli();
    }

    private record PlanItem(long id, String businessDate, long start, long end) {
    }
}
