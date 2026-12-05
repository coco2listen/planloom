package com.planloom.schedule;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import com.planloom.settings.service.BusinessDayService;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@SpringBootTest
@Import(FileClockTestConfig.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ScheduleContractTest {
    private static final String TODAY = "2026-03-07";
    private static final String PAGE = "/api/schedule";
    private static final String TEMPLATE = PAGE + "/template";
    private static final String EXCEPTIONS = PAGE + "/exceptions";
    private static final String TAGS = "/api/activity-tags";

    @TempDir
    static Path testDirectory;

    private static Path home;

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    BusinessDayService businessDays;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        home = Files.createTempDirectory(testDirectory, "workspace-");
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-03-07T12:00:00Z"}
            """);
        IsolatedWorkspace.configure(registry, home);
    }

    @Test
    void replacesTheWholeDayImmediatelyAndPreservesPublishedItems() throws Exception {
        initialize("UTC", "00:00");
        assertThat(request(get(PAGE)).data().path("configured").asBoolean()).isFalse();
        assertThat(day().path("budget").path("allocatableMinutes").isNull()).isTrue();
        String study = builtin("STUDY");
        String sleep = builtin("SLEEP");
        assertThat(saveTemplate(study, "08:00", "10:00").status()).isEqualTo(200);
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isEqualTo(120);
        assertThat(saveTemplate(study, "08:00", "09:00").status()).isEqualTo(200);
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isEqualTo(60);
        seedPublishedItem(study);
        List<Map<String, Object>> before = jdbc.queryForList("SELECT * FROM plan_item");

        Observation created = request(write(post(EXCEPTIONS), """
            {"businessDate":"%s","slots":[%s]}
            """.formatted(TODAY, anchoredSlot(sleep))));
        assertThat(created.status()).isEqualTo(201);
        assertThat(day().path("source").asString()).isEqualTo("EXCEPTION");
        assertThat(day().path("slots").path(0).path("startLocal").asString()).isEqualTo(TODAY + "T00:00");
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isZero();
        assertThat(saveTemplate(study, "06:00", "10:00").status()).isEqualTo(200);
        assertThat(day().path("source").asString()).isEqualTo("EXCEPTION");
        String exception = EXCEPTIONS + "/" + created.data().path("exceptionId").asString();
        Observation updated = request(write(put(exception), """
            {"slots":[%s]}
            """.formatted(anchoredSlot(study))));
        assertThat(updated.status()).isEqualTo(200);
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isEqualTo(1440);
        assertThat(request(write(delete(exception), null)).status()).isEqualTo(200);
        assertThat(day().path("source").asString()).isEqualTo("BASE_TEMPLATE");
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isEqualTo(240);
        assertThat(jdbc.queryForList("SELECT * FROM plan_item")).isEqualTo(before);
        assertThat(jdbc.queryForList("SELECT id FROM schedule_exception_slot")).isEmpty();
        assertThat(request(write(put(TEMPLATE), """
            {"baseSlots":[]}
            """)).status()).isEqualTo(200);
        assertThat(day().path("configured").asBoolean()).isFalse();
    }

    @Test
    void validatesReplacementBeforeDiscardingTheSavedTemplate() throws Exception {
        initialize("UTC", "00:00");
        String study = builtin("STUDY");
        assertThat(saveTemplate(study, "23:00", "02:00").status()).isEqualTo(200);
        Observation overlap = request(write(put(TEMPLATE), """
            {"baseSlots":[%s,%s]}
            """.formatted(slot(study, "23:00", "02:00"), slot(study, "01:00", "03:00"))));
        Observation obsolete = request(write(put(TEMPLATE), """
            {"baseSlots":[],"weekdayOverrides":[]}
            """));

        assertThat(overlap.status()).isEqualTo(422);
        assertThat(overlap.code()).isEqualTo("SCHEDULE_COVERAGE_INVALID");
        assertThat(obsolete.status()).isEqualTo(400);
        assertThat(request(get(PAGE + "/template-versions")).status()).isEqualTo(404);
        assertThat(day().path("budget").path("allocatableMinutes").asInt()).isEqualTo(180);
    }

    @Test
    void readsAndPatchesPreferencesThroughTheSharedRowAndKeepsSleepDisplayOnly() throws Exception {
        initialize("UTC", "00:00");
        String sleep = builtin("SLEEP");
        assertThat(request(get(TAGS)).data().path("items").valueStream()
            .map(row -> row.path("builtinCode").asString()).toList())
            .containsExactly("STUDY", "REVIEW", "MEAL", "EXERCISE", "SLEEP", "REST", "FREE");

        Observation updated = request(write(patch(PAGE + "/settings"), """
            {"focusMinutes":40,"researchAdviceEnabled":true}
            """));
        assertThat(updated.status()).isEqualTo(200);
        assertThat(updated.data().propertyNames()).containsExactlyInAnyOrder(
            "focusMinutes", "restMinutes", "researchAdviceEnabled");
        assertThat(updated.data().path("restMinutes").asInt()).isEqualTo(10);
        assertThat(jdbc.queryForObject("SELECT focus_minutes FROM global_setting", Integer.class)).isEqualTo(40);
        assertThat(request(write(patch(PAGE + "/settings"), """
            {"restMinutes":null,"focusMinutes":45}
            """)).status()).isEqualTo(400);
        assertThat(request(write(patch("/api/repetition/settings"), """
            {"baseVersion":0,"round2Days":4}
            """)).status()).isEqualTo(200);
        assertThat(request(get(PAGE)).data().path("repetitionSettings").path("round2Days").asInt()).isEqualTo(4);

        assertThat(request(write(patch(TAGS + "/" + sleep), """
            {"includeInPlan":true}
            """)).status()).isEqualTo(422);
        assertThat(request(write(post("/api/days/" + TODAY + "/unplanned-activities"), """
            {"name":"睡眠","activityTagId":"%s"}
            """.formatted(sleep))).code()).isEqualTo("ACTIVITY_TAG_UNAVAILABLE");
    }

    @Test
    void rejectsBoundaryChangesThatInvalidateExceptions() throws Exception {
        initialize("UTC", "00:00");
        String study = builtin("STUDY");
        Observation anchored = request(write(post(EXCEPTIONS), """
            {"businessDate":"2026-03-08","slots":[%s]}
            """.formatted(anchoredSlot(study))));
        Observation concrete = request(write(post(EXCEPTIONS), """
            {"businessDate":"2026-03-09","slots":[{"start":{"local":"2026-03-09T01:00"},
              "end":{"local":"2026-03-09T02:00"},"activityTagId":"%s","fixedOccupied":false}]}
            """.formatted(study)));
        assertThat(anchored.status()).isEqualTo(201);
        assertThat(concrete.status()).isEqualTo(201);

        Observation changed = request(write(put("/api/settings/business-day"), """
            {"zoneId":"UTC","boundaryTime":"04:00"}
            """));
        assertThat(changed.status()).isEqualTo(409);
        assertThat(changed.code()).isEqualTo("SCHEDULE_EXCEPTION_INVALID");
        assertThat(changed.body().path("affectedDates").valueStream().map(JsonNode::asString).toList())
            .containsExactly("2026-03-09");
        assertThat(effective("2026-03-09", "2026-03-09").path(0).path("startAt").asString())
            .isEqualTo("2026-03-09T00:00:00Z");
    }

    @Test
    void crossBoundaryTemplateUsesBusinessDayAndKeepsContinuationTimes() throws Exception {
        initialize("America/New_York", "00:00");
        saveTemplate(builtin("SLEEP"), "23:00", "07:00");
        JsonNode days = effective("2026-03-08", "2026-03-09");
        JsonNode first = days.path(0);
        JsonNode left = first.path("slots").path(2);
        JsonNode right = days.path(1).path("slots").path(0);

        assertThat("""
            DST business day: %s–%s
            last: %s–%s continues until %s
            next: %s–%s continued from %s
            """.formatted(
            first.path("startAt").asString(), first.path("endAt").asString(),
            left.path("startLocal").asString(), left.path("endLocal").asString(),
            left.path("continuesUntil").asString(),
            right.path("startLocal").asString(), right.path("endLocal").asString(),
            right.path("continuedFrom").asString()))
            .isEqualTo("""
                DST business day: 2026-03-08T00:00:00-05:00–2026-03-09T00:00:00-04:00
                last: 2026-03-08T23:00–2026-03-09T00:00 continues until 07:00
                next: 2026-03-09T00:00–2026-03-09T07:00 continued from 23:00
                """);
    }

    @Test
    void executionRangeUsesBothOffsetsOfAmbiguousLocalTimeAndRejectsDstGap() throws Exception {
        initialize("America/New_York", "04:00");
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-11-19T12:00:00Z"}
            """);
        String tag = builtin("STUDY");
        String fall = "/api/days/2026-10-31/unplanned-activities";
        String spring = "/api/days/2026-03-07/unplanned-activities";
        String template = """
            {"name":"时段校验","activityTagId":"%s","timeRange":{"start":%s,"end":%s}}
            """;
        String first = """
            {"local":"2026-11-01T01:20"}
            """;
        String firstEnd = """
            {"local":"2026-11-01T01:40"}
            """;
        String second = """
            {"local":"2026-11-01T01:20","offsetMinutes":-300}
            """;
        String secondEnd = """
            {"local":"2026-11-01T01:40","offsetMinutes":-300}
            """;
        Observation earlier = request(write(post(fall), template.formatted(tag, first, firstEnd)));
        Observation later = request(write(post(fall), template.formatted(tag, second, secondEnd)));
        assertThat(earlier.status()).as(earlier.body().toString()).isEqualTo(201);
        assertThat(later.status()).as(later.body().toString()).isEqualTo(201);
        assertThat(earlier.data().at("/segments/0/startedAt").asString()).isEqualTo("2026-11-01T05:20:00Z");
        assertThat(later.data().at("/segments/0/startedAt").asString()).isEqualTo("2026-11-01T06:20:00Z");
        assertThat(earlier.data().at("/segments/0/businessDate").asString()).isEqualTo("2026-10-31");
        assertThat(later.data().at("/segments/0/businessDate").asString()).isEqualTo("2026-10-31");
        String gap = """
            {"local":"2026-03-08T02:20"}
            """;
        String afterGap = """
            {"local":"2026-03-08T03:00"}
            """;
        Observation invalid = request(write(post(spring), template.formatted(tag, gap, afterGap)));
        assertThat(invalid.status()).isEqualTo(422);
        assertThat(invalid.code()).isEqualTo("INVALID_LOCAL_TIME");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM execution_segment", Integer.class)).isEqualTo(2);
    }

    private void seedPublishedItem(String study) {
        LocalDate date = LocalDate.parse(TODAY);
        long start = Instant.parse(TODAY + "T08:00:00Z").toEpochMilli();
        long end = Instant.parse(TODAY + "T09:00:00Z").toEpochMilli();
        businessDays.fix(date);
        businessDays.markPublished(date, Instant.ofEpochMilli(start));
        jdbc.update("""
            INSERT INTO plan_item
              (id, business_date, kind, task_name, activity_tag_id, start_at, end_at, created_at, updated_at)
            VALUES (1, ?, 'TASK', '已发布计划项', ?, ?, ?, ?, ?)
            """, TODAY, Long.parseLong(study), start, end, start, start);
    }

    private void initialize(String zone, String boundary) throws Exception {
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), zone, boundary);
    }

    private JsonNode day() throws Exception {
        return effective(TODAY, TODAY).path(0);
    }

    private JsonNode effective(String from, String to) throws Exception {
        return request(get(PAGE + "/effective").param("from", from).param("to", to)).data().path("days");
    }

    private String builtin(String code) throws Exception {
        return request(get(TAGS)).data().path("items").valueStream()
            .filter(tag -> code.equals(tag.path("builtinCode").asString()))
            .findFirst().orElseThrow().path("activityTagId").asString();
    }

    private ObjectNode anchoredSlot(String tag) {
        return json.createObjectNode().putNull("start").putNull("end")
            .put("activityTagId", tag).put("fixedOccupied", false);
    }

    private ObjectNode slot(String tag, String start, String end) {
        return json.createObjectNode().put("startTime", start).put("endTime", end)
            .put("activityTagId", tag).put("fixedOccupied", false);
    }

    private Observation saveTemplate(String tag, String start, String end) throws Exception {
        return request(write(put(TEMPLATE), """
            {"baseSlots":[%s]}
            """.formatted(slot(tag, start, end))));
    }

    private MockHttpServletRequestBuilder write(MockHttpServletRequestBuilder request, String body) {
        request.header("Origin", "http://localhost");
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return request;
    }

    private Observation request(MockHttpServletRequestBuilder request) throws Exception {
        MvcResult result = mvc.perform(
            request.header("Host", "localhost").header("X-Planloom-Request", "1")
                .header("Sec-Fetch-Site", "same-origin")
                .with(req -> {
                    req.setServletPath(req.getRequestURI());
                    return req;
                }))
            .andReturn();
        return new Observation(result.getResponse().getStatus(),
            json.readTree(result.getResponse().getContentAsByteArray()));
    }

    private record Observation(int status, JsonNode body) {
        JsonNode data() {
            return body.path("data");
        }

        String code() {
            return body.path("code").asString();
        }
    }
}
