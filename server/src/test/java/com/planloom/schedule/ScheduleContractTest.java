package com.planloom.schedule;

import com.planloom.settings.service.BusinessDayService;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * 通过 MockMvc 验证周模板生效与写入竞争、作息例外锚定、PATCH 语义和日界切换。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ScheduleContractTest {
    @Autowired
    BusinessDayService businessDays;
    /**
     * MockMvc 同源请求使用的 Host。
     */
    private static final String HOST = "127.0.0.1:18094";
    /**
     * 夏令时切换测试采用的模板生效业务日期。
     */
    private static final String DATE = "2026-03-08";
    /**
     * 业务日界配置请求路径。
     */
    private static final String SETTINGS = "/api/settings/business-day";
    /**
     * 有效作息请求路径。
     */
    private static final String EFFECTIVE = "/api/schedule/effective";
    /**
     * 周模板保存路径。
     */
    private static final String TEMPLATE = "/api/schedule/week-template";
    /**
     * 作息例外集合请求路径。
     */
    private static final String EXCEPTIONS = "/api/schedule/exceptions";
    /**
     * 活动标签集合请求路径。
     */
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
    private Cookie csrf;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        home = Files.createTempDirectory(testDirectory, "workspace-");
        Files.writeString(home.resolve("config.json"), "{\"port\":18094}");
        Files.writeString(home.resolve("test-clock.json"), """
            {"mode":"FIXED","instant":"2026-03-07T12:00:00Z"}
            """);
        registry.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void pendingTemplateAndAnchoredExceptionFollowTheBusinessDayTransition() throws Exception {
        initialize();
        ArrayList<String> observed = new ArrayList<>();

        JsonNode next = request(get(SETTINGS)).data().path("nextBusinessDay");
        observed.add("DST: " + next.path("businessDate").asString() + " " + next.path("durationMinutes").asInt());
        JsonNode schedule = request(get("/api/schedule")).data();
        observed.add("example: " + schedule.path("exampleTemplate").path("coverage").path("complete").asBoolean()
            + " budget=" + schedule.path("selectedDay").path("budget").path("allocatableMinutes").isNull());

        JsonNode tags = request(get(TAGS)).data().path("items");
        String sleep = id(tags, "SLEEP");
        String study = id(tags, "STUDY");
        List<? extends Map<String, ?>> entries = IntStream.rangeClosed(1, 7)
            .mapToObj(weekday -> Map.of("weekday", weekday, "start", "00:00", "end", "00:00",
                "activityTagId", study, "fixedOccupied", false))
            .toList();
        ObjectNode proposal = json.createObjectNode();
        proposal.putNull("baseCurrentVersionId");
        proposal.putNull("basePendingVersionId");
        proposal.putNull("basePendingVersion");
        proposal.put("effectiveFromDate", DATE);
        proposal.set("slots", json.valueToTree(entries));
        Observation preview = request(write(post(TEMPLATE + "/preview"), null, proposal.toString()));
        proposal.put("previewBasis", preview.data().path("previewBasis").asString());
        Observation saved = request(write(put(TEMPLATE), "week", proposal.toString()));
        Observation replay = request(write(put(TEMPLATE), "week", proposal.toString()));
        Observation stale = request(write(put(TEMPLATE), "week-stale", proposal.toString()));
        LocalDate effectiveFrom = LocalDate.parse(DATE);
        assertThat(List.of(
            businessDays.businessDay(effectiveFrom.minusDays(1)).scheduleConfigured(),
            businessDays.businessDay(effectiveFrom).scheduleConfigured()).toString())
            .isEqualTo("[false, true]");
        observed.add("week: " + preview.status() + "/" + saved.status() + "/" + replay.status() + "/" + stale.code()
            + " state=" + saved.data().path("state").asString());

        Observation settings = request(write(patch("/api/schedule/settings"), "preferences",
            "{\"baseVersion\":0,\"focusMinutes\":45,\"researchAdviceEnabled\":true}"));
        Observation range = request(get(EFFECTIVE).param("from", "2026-03-07").param("to", "2026-04-06"));
        JsonNode days = range.data().path("days");
        observed.add("range: " + range.status() + " days=" + days.size() + " focus="
            + settings.data().path("focusMinutes").asInt() + " advice="
            + range.data().path("researchAdviceEnabled").asBoolean()
            + " budget=" + days.path(1).path("budget").path("allocatableMinutes").asInt());

        observeAnchoredExceptions(sleep, observed);

        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
            DST: 2026-03-08 1380
            example: true budget=true
            week: 200/201/201/WEEK_TEMPLATE_CHANGED state=PENDING
            range: 200 days=31 focus=45 advice=true budget=1380
            exception: INVALID_LOCAL_TIME/201/ACTIVITY_TAG_IN_USE ref=2026-03-08
            zone only: true 1440 true
            change: 200/200 valid=true date=2026-03-08 duration=1320
            recreate: 200/200/201 new id=true
            """);
    }

    @Test
    void templateRacesRespectVersionAndCurrentDay() throws Exception {
        initialize();
        JsonNode tags = request(get(TAGS)).data().path("items");
        String study = id(tags, "STUDY");
        String meal = id(tags, "MEAL");
        Observation created = request(saveTemplate(template(DATE, study), "first"));
        String pendingId = created.data().path("versionId").asString();

        Observation blockedPending =
            request(write(post(TAGS + "/" + study + "/disable"), "pending-ref", "{\"baseVersion\":0}"));
        ObjectNode edit = template(DATE, meal).put("basePendingVersionId", pendingId).put("basePendingVersion", 0);
        MockHttpServletRequestBuilder stale = saveTemplate(edit, "stale-edit");
        Observation saved = request(saveTemplate(edit, "winner"));
        Observation lost = request(stale);
        ObjectNode nextEdit =
            template("2026-03-09", study).put("basePendingVersionId", pendingId).put("basePendingVersion", 1);
        MockHttpServletRequestBuilder afterMidnight = saveTemplate(nextEdit, "day-race");

        clock("2026-03-08T07:00:00Z");
        Observation dayRace = request(afterMidnight);
        Observation blockedCurrent =
            request(write(post(TAGS + "/" + meal + "/disable"), "current-ref", "{\"baseVersion\":0}"));
        JsonNode schedule = request(get("/api/schedule")).data();
        Observation enabled =
            request(write(patch(TAGS + "/" + meal), "include-life", "{\"baseVersion\":0,\"includeInPlan\":true}"));
        Observation fixedTag =
            request(write(patch(TAGS + "/" + meal), "locked-tag", "{\"baseVersion\":1,\"name\":\"新名称\"}"));
        Observation lostTagEdit =
            request(write(patch(TAGS + "/" + meal), "tag-race", "{\"baseVersion\":0,\"includeInPlan\":false}"));
        String historicalReference = observeHistoricalTagReference(study, meal, pendingId);
        JsonNode staleDetails = lost.body().path("weekTemplateChanged");
        JsonNode dayDetails = dayRace.body().path("weekTemplateChanged");
        assertThat("""
            pending reference: %s current=%d pending=%d
            winning edit: %d version=%d same-id=%b
            stale edit: %s latest=%d
            business day race: %s current-match=%b pending-cleared=%b
            current reference: %s current=%d pending=%d
            effective: %s saved-tag=%b
            tag edits: %d version=%d locked=%s stale=%s
            """.formatted(
            blockedPending.code(),
            blockedPending.body().path("activityTagReferences").path("weekTemplateSlotCount").asInt(),
            blockedPending.body().path("activityTagReferences").path("pendingTemplateSlotCount").asInt(),
            saved.status(), saved.data().path("version").asInt(),
            pendingId.equals(saved.data().path("versionId").asString()),
            lost.code(), staleDetails.path("pendingVersion").asInt(),
            dayRace.code(), pendingId.equals(dayDetails.path("currentVersionId").asString()),
            dayDetails.path("pendingVersionId").isNull(),
            blockedCurrent.code(),
            blockedCurrent.body().path("activityTagReferences").path("weekTemplateSlotCount").asInt(),
            blockedCurrent.body().path("activityTagReferences").path("pendingTemplateSlotCount").asInt(),
            schedule.path("currentVersion").path("state").asString(),
            meal.equals(schedule.path("selectedDay").path("slots").path(0).path("activityTag").path("activityTagId")
                .asString()),
            enabled.status(), enabled.data().path("version").asInt(), fixedTag.code(), lostTagEdit.code())
            + historicalReference)
            .isEqualTo("""
                pending reference: ACTIVITY_TAG_IN_USE current=0 pending=7
                winning edit: 200 version=1 same-id=true
                stale edit: WEEK_TEMPLATE_CHANGED latest=1
                business day race: WEEK_TEMPLATE_CHANGED current-match=true pending-cleared=true
                current reference: ACTIVITY_TAG_IN_USE current=7 pending=0
                effective: CURRENT saved-tag=true
                tag edits: 200 version=1 locked=FIELD_LOCKED stale=VERSION_CONFLICT
                historical reference: publish=201 disable=200 version=2 same-id=true
                """);
    }

    @Test
    void schedulePatchesRetainOmittedFieldsAndRejectExplicitNull() throws Exception {
        initialize();
        Observation created = request(write(post(TAGS), "patch-baseline-tag", """
            {"name":"散步","category":"LIFE","colorKey":"exercise","includeInPlan":true}
            """));
        String tag = TAGS + "/" + created.data().path("activityTagId").asString();
        Observation updatedTag = request(write(patch(tag), "patch-omit-tag", """
            {"baseVersion":0,"includeInPlan":false}
            """));
        Observation nullTag = request(write(patch(tag), "patch-null-tag", """
            {"baseVersion":1,"name":null,"includeInPlan":true}
            """));
        String settings = "/api/schedule/settings";
        Observation updatedSettings = request(write(patch(settings), "patch-omit-settings", """
            {"baseVersion":0,"focusMinutes":40}
            """));
        Observation nullSettings = request(write(patch(settings), "patch-null-settings", """
            {"baseVersion":1,"restMinutes":null,"focusMinutes":45}
            """));
        assertThat("""
            tag: %d name=%s color=%s include=%b
            tag null: %d %s %s
            settings: %d focus=%d rest=%d advice=%b
            settings null: %d %s %s
            """.formatted(
            updatedTag.status(), updatedTag.data().path("name").asString(),
            updatedTag.data().path("colorKey").asString(), updatedTag.data().path("includeInPlan").asBoolean(),
            nullTag.status(), nullTag.code(), nullTag.body().path("fieldErrors"),
            updatedSettings.status(), updatedSettings.data().path("focusMinutes").asInt(),
            updatedSettings.data().path("restMinutes").asInt(),
            updatedSettings.data().path("researchAdviceEnabled").asBoolean(),
            nullSettings.status(), nullSettings.code(), nullSettings.body().path("fieldErrors")))
            .isEqualTo("""
                tag: 200 name=散步 color=exercise include=false
                tag null: 400 VALIDATION_FAILED [{"field":"name","message":"不允许为 null"}]
                settings: 200 focus=40 rest=10 advice=false
                settings null: 400 VALIDATION_FAILED [{"field":"restMinutes","message":"不允许为 null"}]
                """);
    }

    @Test
    void repeatedWallTimeAndFixedTomorrowControlBoundaryChanges() throws Exception {
        clock("2026-10-30T12:00:00Z");
        initialize();
        // 通过已经运行 V1 的库准备早期版本曾允许写入的非整点配置。
        jdbc.update("""
            INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
            SELECT id + 1, '2026-10-31', '01:30', zone_id, operation_id, created_at FROM day_boundary_setting
            """);
        JsonNode tags = request(get(TAGS)).data().path("items");
        String study = id(tags, "STUDY");
        String sleep = id(tags, "SLEEP");
        request(saveTemplate(template("2026-10-31", study), "overlap-template"));

        clock("2026-11-01T05:29:59Z");
        JsonNode before = request(get(SETTINGS)).data();
        clock("2026-11-01T05:30:00Z");
        JsonNode at = request(get(SETTINGS)).data();
        clock("2026-11-01T06:30:00Z");
        JsonNode repeated = request(get(SETTINGS)).data();

        String repeatedTime = """
            {"businessDate":"2026-11-01","slots":[
              {"start":null,"end":{"local":"2026-11-01T01:45"},"activityTagId":"%1$s","fixedOccupied":true},
              {"start":{"local":"2026-11-01T01:45"},"end":{"local":"2026-11-01T01:45","offsetMinutes":-300},
               "activityTagId":"%1$s","fixedOccupied":true},
              {"start":{"local":"2026-11-01T01:45","offsetMinutes":-300},"end":null,
               "activityTagId":"%1$s","fixedOccupied":true}]}
            """.formatted(sleep);
        Observation badOffset =
            request(write(post(EXCEPTIONS), "invalid-offset", repeatedTime.replace("-300", "-360")));
        Observation exception = request(write(post(EXCEPTIONS), "overlap", repeatedTime));
        JsonNode repeatedSlot = exception.data().path("slots").path(1).path("timeRange");
        Duration overlapRange = java.time.Duration.between(
            java.time.OffsetDateTime.parse(repeatedSlot.path("startAt").asString()),
            java.time.OffsetDateTime.parse(repeatedSlot.path("endAt").asString()));
        String boundaryChange = observeBoundaryChangeAfterTomorrowIsFixed(sleep);
        String pins = observeBusinessDayPins(sleep, at);

        assertThat("""
            repeated boundary: %s/%s/%s starts=%s duration=%d legacy=%s
            overlap: %s/%d real minutes=%d
            """.formatted(
            businessDate(before), businessDate(at), businessDate(repeated),
            java.time.OffsetDateTime.parse(at.path("currentBusinessDay").path("startAt").asString()).toInstant(),
            at.path("currentBusinessDay").path("durationMinutes").asInt(),
            at.path("current").path("boundaryTime").asString(),
            badOffset.code(), exception.status(), overlapRange.toMinutes()) + boundaryChange + pins)
            .isEqualTo(
                """
                    repeated boundary: 2026-10-31/2026-11-01/2026-11-01 starts=2026-11-01T05:30:00Z \
                    duration=1500 legacy=01:30
                    overlap: INVALID_LOCAL_TIME/201 real minutes=60
                    invalid transition: SCHEDULE_EXCEPTION_INVALID/ZERO_LENGTH/BUSINESS_DAY_CHANGE_INVALID
                    future read keeps basis: true
                    draft and stale: 201/PREVIEW_OUTDATED
                    deferred: 2026-11-03/BUSINESS_DAY_FIXED/DRAFT
                    confirmed: 200 scheduled=2026-11-03 history=3 second=BUSINESS_DAY_CHANGE_SCHEDULED
                    pins: 201/201 2026-10-29..2026-11-07 count=10 gaps=0 legacy-interval=true current=01:00
                    """);
    }

    private void observeAnchoredExceptions(String sleep, List<String> observed) throws Exception {
        String exceptionBody = """
            {"businessDate":"%s","slots":[{"start":null,"end":null,
             "activityTagId":"%s","fixedOccupied":true}]}
            """.formatted(DATE, sleep);
        Observation gap = request(write(post(EXCEPTIONS), "gap", """
            {"businessDate":"%s","slots":[{"start":{"local":"2026-03-08T02:30"},"end":null,
             "activityTagId":"%s","fixedOccupied":true}]}
            """.formatted(DATE, sleep)));
        Observation created = request(write(post(EXCEPTIONS), "exception", exceptionBody));
        String exceptionId = created.data().path("exceptionId").asString();
        Observation used = request(write(post(TAGS + "/" + sleep + "/disable"), "disable-used", "{\"baseVersion\":0}"));
        observed.add("exception: " + gap.code() + "/" + created.status() + "/" + used.code() + " ref="
            + used.body().path("activityTagReferences").path("exceptionDates").path(0).asString());

        JsonNode zoneOnly = request(write(post(SETTINGS + "/preview"), null,
            "{\"boundaryTime\":\"02:00\",\"zoneId\":\"America/Chicago\"}")).data();
        observed.add("zone only: " + zoneOnly.path("applicable").asBoolean() + " "
            + zoneOnly.path("transitionDay").path("durationMinutes").asInt() + " "
            + zoneOnly.path("affectedExceptions").path(0).path("valid").asBoolean());

        String proposed = "{\"boundaryTime\":\"01:00\",\"zoneId\":\"America/New_York\"}";
        Observation changePreview = request(write(post(SETTINGS + "/preview"), null, proposed));
        ObjectNode confirmation = (tools.jackson.databind.node.ObjectNode)json.readTree(proposed);
        confirmation.put("previewBasis", changePreview.data().path("previewBasis").asString());
        Observation confirmed = request(write(put(SETTINGS), "boundary", confirmation.toString()));
        JsonNode changed = request(get(EFFECTIVE).param("from", DATE).param("to", DATE)).data().path("days").path(0);
        observed.add("change: " + changePreview.status() + "/" + confirmed.status() + " valid="
            + changePreview.data().path("affectedExceptions").path(0).path("valid").asBoolean()
            + " date=" + confirmed.data().path("scheduled").path("effectiveFromDate").asString()
            + " duration=" + changed.path("budget").path("fixedOccupiedMinutes").asInt());

        Observation deleted =
            request(write(delete(EXCEPTIONS + "/" + exceptionId).param("baseVersion", "0"), "delete", null));
        Observation deletedReplay =
            request(write(delete(EXCEPTIONS + "/" + exceptionId).param("baseVersion", "0"), "delete", null));
        Observation recreated = request(write(post(EXCEPTIONS), "recreated", exceptionBody));
        observed.add("recreate: " + deleted.status() + "/" + deletedReplay.status() + "/" + recreated.status()
            + " new id=" + !exceptionId.equals(recreated.data().path("exceptionId").asString()));
    }

    private String observeHistoricalTagReference(String study, String meal, String pendingId) throws Exception {
        String historicalDate = "2026-03-09";
        String draftBody = """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":"历史计划","unscheduledTasks":[],
             "items":[{"kind":"LIFE","activityTagId":"%1$s","timeRange":{
                    "start":{"local":"%2$sT10:00"},"end":{"local":"%2$sT11:00"}},"aiReason":"保留用餐"}]}
            """.formatted(meal, historicalDate);
        Observation draft = createDraft(historicalDate, "history-draft", draftBody);
        Observation publication =
            request(write(post("/api/drafts/" + draft.data().path("draftId").asString() + "/publish"),
                "history-publish", "{\"baseDraftVersion\":0}"));
        ObjectNode newWeek = template("2026-03-10", study).put("baseCurrentVersionId", pendingId);
        request(saveTemplate(newWeek, "remove-reference"));
        clock("2026-03-10T06:00:00Z");
        Observation disabled =
            request(write(post(TAGS + "/" + meal + "/disable"), "only-history", "{\"baseVersion\":1}"));
        JsonNode historical =
            request(get("/api/days/" + historicalDate)).data().path("items").path(0).path("activityTag");
        return """
            historical reference: publish=%d disable=%d version=%d same-id=%b
            """.formatted(publication.status(), disabled.status(), disabled.data().path("version").asInt(),
            meal.equals(historical.path("activityTagId").asString()));
    }

    private String observeBoundaryChangeAfterTomorrowIsFixed(String sleep) throws Exception {
        Observation future = request(write(post(EXCEPTIONS), "future", """
            {"businessDate":"2026-11-02","slots":[
              {"start":null,"end":{"local":"2026-11-03T01:15"},"activityTagId":"%1$s","fixedOccupied":true},
              {"start":{"local":"2026-11-03T01:15"},"end":null,"activityTagId":"%1$s","fixedOccupied":true}]}
            """.formatted(sleep)));
        ObjectNode change = json.createObjectNode().put("boundaryTime", "01:00").put("zoneId", "America/New_York");
        JsonNode blocked = request(write(post(SETTINGS + "/preview"), null, change.toString())).data();
        Observation rejected = request(confirmBoundary(change, blocked, "invalid-boundary"));
        request(write(delete(EXCEPTIONS + "/" + future.data().path("exceptionId").asString()).param("baseVersion", "0"),
            "remove-future", null));

        JsonNode preview = request(write(post(SETTINGS + "/preview"), null, change.toString())).data();
        MockHttpServletRequestBuilder initialConfirmation = confirmBoundary(change, preview, "stale-boundary");
        request(get(EFFECTIVE).param("from", "2026-11-02").param("to", "2026-11-10"));
        JsonNode afterRead = request(write(post(SETTINGS + "/preview"), null, change.toString())).data();
        Observation draft = createDraft("2026-11-02", "fix-tomorrow",
            "{\"draftId\":null,\"baseDraftVersion\":null,\"aiSummary\":\"验证业务日期\",\"unscheduledTasks\":[]"
                + ",\"items\":[]}");
        Observation stale = request(initialConfirmation);
        JsonNode delayed = request(write(post(SETTINGS + "/preview"), null, change.toString())).data();
        Observation confirmed = request(confirmBoundary(change, delayed, "valid-boundary"));
        Observation alreadyScheduled = request(confirmBoundary(change, delayed, "already-scheduled"));

        return """
            invalid transition: %s/%s/%s
            future read keeps basis: %b
            draft and stale: %d/%s
            deferred: %s/%s/%s
            confirmed: %d scheduled=%s history=%d second=%s
            """.formatted(
            blocked.path("blockingReasons").path(0).asString(),
            blocked.path("affectedExceptions").path(0).path("issues").path(0).path("kind").asString(),
            rejected.code(),
            preview.path("previewBasis").equals(afterRead.path("previewBasis")),
            draft.status(), stale.code(),
            delayed.path("effectiveFromDate").asString(), delayed.path("delay").path("reason").asString(),
            delayed.path("delay").path("fixedBy").path(0).asString(),
            confirmed.status(), confirmed.data().path("scheduled").path("effectiveFromDate").asString(),
            confirmed.data().path("history").size(), alreadyScheduled.code());
    }

    private String observeBusinessDayPins(String sleep, JsonNode at) throws Exception {
        clock("2026-11-06T12:00:00Z");
        Observation forward = createDraft("2026-11-07", "forward-pin",
            "{\"draftId\":null,\"baseDraftVersion\":null,\"aiSummary\":\"连续固化\",\"unscheduledTasks\":[],\"items\":[]}");
        Observation backward = request(write(post("/api/days/2026-10-29/unplanned-activities"), "backward-pin",
            "{\"name\":\"历史补录\",\"activityTagId\":\"" + sleep + "\"}"));
        List<String> fixedDates = jdbc.queryForList("""
            SELECT business_date FROM business_day ORDER BY business_date
            """, String.class);
        Integer gaps = jdbc.queryForObject("""
            SELECT count(*) FROM business_day d
            JOIN business_day next ON next.business_date = date(d.business_date, '+1 day')
            WHERE d.end_at != next.start_at
            """, Integer.class);
        JsonNode formerlyCurrent = request(get(EFFECTIVE).param("from", "2026-11-01").param("to", "2026-11-01"))
            .data().path("days").path(0);
        JsonNode newCurrent = request(get(SETTINGS)).data();

        return """
            pins: %d/%d %s..%s count=%d gaps=%d legacy-interval=%b current=%s
            """.formatted(
            forward.status(), backward.status(), fixedDates.getFirst(), fixedDates.getLast(), fixedDates.size(), gaps,
            formerlyCurrent.path("startAt").equals(at.path("currentBusinessDay").path("startAt")),
            newCurrent.path("current").path("boundaryTime").asString());
    }

    private Observation createDraft(String date, String key, String body) throws Exception {
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        return request(put("/api/days/" + date + "/draft").header("Authorization", "Bearer " + bearer)
            .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ObjectNode template(String date, String tag) {
        ObjectNode result = json.createObjectNode().put("effectiveFromDate", date);
        result.putNull("baseCurrentVersionId");
        result.putNull("basePendingVersionId");
        result.putNull("basePendingVersion");
        result.set("slots",
            json.valueToTree(IntStream.rangeClosed(1, 7)
                .mapToObj(weekday -> Map.of("weekday", weekday, "start", "00:00", "end", "00:00",
                    "activityTagId", tag, "fixedOccupied", false))
                .toList()));
        return result;
    }

    private MockHttpServletRequestBuilder saveTemplate(ObjectNode draft, String key) throws Exception {
        Observation preview = request(write(post(TEMPLATE + "/preview"), null, draft.toString()));
        return write(put(TEMPLATE), key, draft.deepCopy()
            .put("previewBasis", preview.data().path("previewBasis").asString()).toString());
    }

    private MockHttpServletRequestBuilder confirmBoundary(ObjectNode change, JsonNode preview, String key) {
        return write(put(SETTINGS), key, change.deepCopy()
            .put("previewBasis", preview.path("previewBasis").asString()).toString());
    }

    private static String businessDate(JsonNode settings) {
        return settings.path("currentBusinessDay").path("businessDate").asString();
    }

    private static void clock(String instant) throws IOException {
        Path next = home.resolve("test-clock.next");
        Files.writeString(next, "{\"mode\":\"FIXED\",\"instant\":\"" + instant + "\"}");
        Files.move(next, home.resolve("test-clock.json"), StandardCopyOption.ATOMIC_MOVE,
            StandardCopyOption.REPLACE_EXISTING);
    }

    private void initialize() throws Exception {
        csrf = mvc.perform(get("/api/app-shell").header("Host", HOST).header("Sec-Fetch-Site", "same-origin")
            .with(request -> {
                request.setServletPath(request.getRequestURI());
                return request;
            })).andReturn().getResponse().getCookie("XSRF-TOKEN");
        Path space = Files.createDirectory(home.resolve("workspace"));
        Map<String, String> init = Map.of("name", "作息验收", "location", space.toString(),
            "zoneId", "America/New_York", "boundaryTime", "02:00");
        request(write(post("/api/setup"), null, json.writeValueAsString(init)));
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            String state = request(get("/api/setup")).data().path("status").asString();
            if (state.equals("COMPLETED")) {
                return;
            }
            if (!state.equals("IN_PROGRESS")) {
                throw new IllegalStateException(state);
            }
            Thread.sleep(Duration.ofMillis(40));
        }
        throw new IllegalStateException("初始化未完成");
    }

    private String id(JsonNode tags, String code) {
        for (JsonNode tag : tags) {
            if (code.equals(tag.path("builtinCode").asString())) {
                return tag.path("activityTagId").asString();
            }
        }
        throw new IllegalStateException(code);
    }

    private MockHttpServletRequestBuilder write(MockHttpServletRequestBuilder request, String key, String body) {
        request.header("Origin", "http://" + HOST).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue());
        if (key != null) {
            request.header("Idempotency-Key", key);
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return request;
    }

    private Observation request(MockHttpServletRequestBuilder request) throws Exception {
        MvcResult result = mvc.perform(request.header("Host", HOST).header("Sec-Fetch-Site", "same-origin")
            .with(req -> {
                req.setServletPath(req.getRequestURI());
                return req;
            })).andReturn();
        return new Observation(result.getResponse().getStatus(),
            json.readTree(result.getResponse().getContentAsByteArray()));
    }

    /**
     * 作息请求的 HTTP 状态码与 JSON 响应体，并提供成功响应的数据访问。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Observation(int status, JsonNode body) {
        JsonNode data() {
            return body.path("data");
        }

        String code() {
            return body.path("code").asString();
        }
    }
}
