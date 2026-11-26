package com.planloom.schedule;

import com.planloom.IsolatedWorkspace;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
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
 * 通过 MockMvc 验证作息按时刻生效、例外锚定、PATCH 语义和日界切换。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ScheduleContractTest {
    /**
     * MockMvc 同源请求使用的 Host。
     */
    private static final String HOST = "127.0.0.1:18094";
    /**
     * 业务日界配置请求路径。
     */
    private static final String SETTINGS = "/api/settings/business-day";
    /**
     * 有效作息请求路径。
     */
    private static final String EFFECTIVE = "/api/schedule/effective";
    /**
     * 作息模板保存路径。
     */
    private static final String TEMPLATE = "/api/schedule/template";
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
    void templateSaveRejectsTheRemovedTodayRemainingField() throws Exception {
        initialize("UTC", "00:00");
        Observation obsolete = request(write(put(TEMPLATE), "obsolete-choice", """
            {"baseSlots":[],"weekdayOverrides":[],"todayRemaining":"KEEP_OLD"}
            """));

        assertThat("%d %s %s".formatted(obsolete.status(), obsolete.code(), obsolete.body().path("fieldErrors")))
            .isEqualTo("""
                400 VALIDATION_FAILED [{"field":"todayRemaining","message":"不允许的字段"}]
                """.stripTrailing());
    }

    @Test
    void scheduleSlotsExposeTagsAndRejectTheRemovedActivityName() throws Exception {
        initialize("UTC", "00:00");
        String sleep = builtin("SLEEP");
        ObjectNode template = template(sleep, "00:00", "00:00");
        ObjectNode obsoleteBase = json.createObjectNode();
        obsoleteBase.putArray("baseSlots").add(slot(sleep, "00:00", "00:00").putNull("activityName"));
        obsoleteBase.putArray("weekdayOverrides");
        ObjectNode obsoleteOverride = template.deepCopy();
        obsoleteOverride.withArray("weekdayOverrides").addObject().put("weekday", 1).putArray("slots")
            .add(slot(sleep, "00:00", "00:00").put("activityName", "旧名称"));
        Observation rejectedBase = request(write(put(TEMPLATE), "obsolete-base", obsoleteBase.toString()));
        Observation rejectedOverride = request(write(put(TEMPLATE), "obsolete-override", obsoleteOverride.toString()));
        Observation saved = request(write(put(TEMPLATE), "tag-only-template", template.toString()));
        Observation page = request(get("/api/schedule"));
        String date = "2026-03-08";
        ObjectNode exceptionSlot = json.createObjectNode().putNull("start").putNull("end")
            .put("activityTagId", sleep).put("fixedOccupied", false);
        ObjectNode obsoleteSlot = exceptionSlot.deepCopy().put("activityName", "旧名称");
        String create = "{\"businessDate\":\"%s\",\"slots\":[%s]}";
        Observation rejectedCreate =
            request(write(post(EXCEPTIONS), "obsolete-create", create.formatted("2026-03-09", obsoleteSlot)));
        Observation created =
            request(write(post(EXCEPTIONS), "tag-only-create", create.formatted(date, exceptionSlot)));
        String path = EXCEPTIONS + "/" + created.data().path("exceptionId").asString();
        String update = "{\"baseVersion\":0,\"slots\":[%s]}";
        Observation updated = request(write(put(path), "tag-only-update", update.formatted(exceptionSlot)));
        Observation rejectedUpdate = request(write(put(path), "obsolete-update", update.formatted(obsoleteSlot)));
        JsonNode effectiveSlot = effective(date, date).path(0).path("slots").path(0);

        assertThat("""
            template save: %d %s
            template read: %d %s
            exception create: %d %s
            exception update: %d %s
            effective: %s
            obsolete base: %s
            obsolete override: %s
            obsolete create: %s
            obsolete update: %s
            """.formatted(saved.status(), responseFields(saved.data()),
            page.status(), slotFields(page.data().path("template").path("baseSlots").path(0)),
            created.status(), slotFields(created.data().path("slots").path(0)),
            updated.status(), slotFields(updated.data().path("slots").path(0)),
            slotFields(effectiveSlot), invalidField(rejectedBase), invalidField(rejectedOverride),
            invalidField(rejectedCreate),
            invalidField(rejectedUpdate)))
            .isEqualTo(
                """
                    template save: 201 [effectiveAt, savedAt, superseded, versionId]
                    template read: 200 睡眠 [activityTag, allocatable, crossesMidnight, endTime, fixedOccupied, startTime]
                    exception create: 201 睡眠 [activityTag, allocatable, anchoredEnd, anchoredStart, continuedFrom, continuesUntil, endLocal, fixedOccupied, source, startLocal, timeRange]
                    exception update: 200 睡眠 [activityTag, allocatable, anchoredEnd, anchoredStart, continuedFrom, continuesUntil, endLocal, fixedOccupied, source, startLocal, timeRange]
                    effective: 睡眠 [activityTag, allocatable, anchoredEnd, anchoredStart, continuedFrom, continuesUntil, endLocal, fixedOccupied, source, startLocal, timeRange]
                    obsolete base: 400 application/problem+json VALIDATION_FAILED [{"field":"activityName","message":"不允许的字段"}]
                    obsolete override: 400 application/problem+json VALIDATION_FAILED [{"field":"activityName","message":"不允许的字段"}]
                    obsolete create: 400 application/problem+json VALIDATION_FAILED [{"field":"activityName","message":"不允许的字段"}]
                    obsolete update: 400 application/problem+json VALIDATION_FAILED [{"field":"activityName","message":"不允许的字段"}]
                    """);
    }

    private static String slotFields(JsonNode slot) {
        return slot.path("activityTag").path("name").asString() + " " + responseFields(slot);
    }

    private static List<String> responseFields(JsonNode object) {
        return object.propertyNames().stream().sorted().toList();
    }

    private static String invalidField(Observation response) {
        return "%d %s %s %s".formatted(response.status(), response.contentType(), response.code(),
            response.body().path("fieldErrors"));
    }

    @Test
    void schedulePageReturnsLongTermConfiguration() throws Exception {
        initialize("America/New_York", "04:00");
        Observation page = request(get("/api/schedule"));

        assertThat("""
            shape: %d %s
            initial: configured=%s boundary=%s template=%s
            """.formatted(page.status(), page.data().propertyNames().stream().sorted().toList(),
            page.data().path("configured"), page.data().path("dayBoundary"), page.data().path("template")))
            .isEqualTo("""
                shape: 200 [activityTags, configured, dayBoundary, repetitionSettings, settings, template]
                initial: configured=false boundary={"localTime":"04:00","timezone":"America/New_York"} template=null
                """);
    }

    @Test
    void scheduleTemplateHistoryRoutesAreUnavailable() throws Exception {
        initialize("UTC", "00:00");
        Observation saved = request(write(put(TEMPLATE), "history-template", """
            {"baseSlots":[],"weekdayOverrides":[]}
            """));
        Observation list = request(get(TEMPLATE + "/versions"));
        Observation version = request(get(TEMPLATE + "/versions/" + saved.data().path("versionId").asString()));

        assertThat("""
            save: %d
            history: %d %s
            version: %d %s
            """.formatted(saved.status(), list.status(), list.code(), version.status(), version.code()))
            .isEqualTo("""
                save: 201
                history: 404 NOT_FOUND
                version: 404 NOT_FOUND
                """);
    }

    @Test
    void templateSaveUsesSaveTimeAndKeepsElapsedTime() throws Exception {
        initialize("UTC", "00:00");
        String study = builtin("STUDY");
        String work = builtin("WORK");
        clock("2026-03-08T08:00:00Z");
        Observation first = saveTemplate("initial", study, "09:00", "12:00");
        clock("2026-03-09T11:00:00Z");
        ObjectNode immediate = template(work, "10:00", "13:00");
        immediate.withArray("weekdayOverrides").addObject().put("weekday", 2).putArray("slots")
            .add(slot(study, "13:00", "16:00"));
        Observation applied = request(write(put(TEMPLATE), "current", immediate.toString()));
        Observation replay = request(write(put(TEMPLATE), "current", immediate.toString()));
        JsonNode web = effective("2026-03-09", "2026-03-11");
        String bearer = Files.readString(home.resolve("mcp-token")).strip();
        Observation mcp = request(get(EFFECTIVE).param("from", "2026-03-09").param("to", "2026-03-11")
            .header("Authorization", "Bearer " + bearer));
        ObjectNode invalid = template(work, "23:00", "07:00");
        invalid.withArray("baseSlots").add(slot(study, "06:00", "09:00"));
        Observation overlap = request(write(put(TEMPLATE), "overlap", invalid.toString()));

        assertThat("""
            first: %d effective=%s
            switch: %d/%d same=%b effective=%s
            today: %s minutes=%d
            tuesday: %s
            wednesday: %s
            mcp: %d same=%b
            overlap: %d %s %s
            """.formatted(
            first.status(), first.data().path("effectiveAt").asString(),
            applied.status(), replay.status(), applied.body().equals(replay.body()),
            applied.data().path("effectiveAt").asString(),
            namedSlots(web.path(0)), web.path(0).path("budget").path("allocatableMinutes").asInt(),
            namedSlots(web.path(1)), namedSlots(web.path(2)), mcp.status(), web.equals(mcp.data().path("days")),
            overlap.status(), overlap.code(), overlap.body().path("coverageIssues").path(0).path("kind").asString()))
            .isEqualTo(
                """
                    first: 201 effective=2026-03-08T08:00:00Z
                    switch: 201/201 same=true effective=2026-03-09T11:00:00Z
                    today: [00:00–09:00 UNSCHEDULED, 09:00–11:00 BASE_TEMPLATE 学习, 11:00–13:00 BASE_TEMPLATE 工作, 13:00–00:00 UNSCHEDULED] minutes=240
                    tuesday: [00:00–13:00 UNSCHEDULED, 13:00–16:00 WEEKDAY_OVERRIDE 学习, 16:00–00:00 UNSCHEDULED]
                    wednesday: [00:00–10:00 UNSCHEDULED, 10:00–13:00 BASE_TEMPLATE 工作, 13:00–00:00 UNSCHEDULED]
                    mcp: 200 same=true
                    overlap: 422 SCHEDULE_COVERAGE_INVALID OVERLAP
                    """);
    }

    @Test
    void templateResultProvesOriginalKeyAndStaleConditionalWriteDoesNotCreateAVersion() throws Exception {
        initialize("UTC", "00:00");
        String payload = template(builtin("STUDY"), "09:00", "12:00").toString();
        String resultPath = TEMPLATE + "/result";
        String header = "X-Planloom-Template-Version";
        Observation absent = request(write(post(resultPath), "local", payload));
        Observation instance = request(write(put(TEMPLATE).header("X-Planloom-Service-Pid", "0"), "local", payload));
        Observation concurrent = request(write(put(TEMPLATE), "other", payload));
        String version = concurrent.data().path("versionId").asString();
        Observation unknown = request(write(post(resultPath), "local", payload));
        Observation stale = request(write(put(TEMPLATE).header(header, "unconfigured"), "local", payload));
        Observation confirmed = request(write(post(resultPath), "other", payload));
        Observation repeated = request(write(put(TEMPLATE).header(header, "unconfigured"), "other", payload));
        Observation accepted = request(write(put(TEMPLATE).header(header, version), "local", payload));
        Observation latest = request(get("/api/schedule"));
        Observation mismatched = request(write(post(resultPath), "local",
            template(builtin("WORK"), "09:00", "12:00").toString()));

        assertThat("""
            no key: %d %b
            stale service: %d %s
            identical other write: %d; original key lookup: %d %b
            stale: %d %s
            confirmed: %d same=%b; replay: %d same=%b
            accepted: %d different=%b and current=%b
            mismatched: %d %s
            """.formatted(absent.status(), absent.data().isNull(), instance.status(), instance.code(),
            concurrent.status(), unknown.status(), unknown.data().isNull(),
            stale.status(), stale.code(),
            confirmed.status(), confirmed.data().equals(concurrent.data()), repeated.status(), repeated.data()
                .equals(concurrent.data()),
            accepted.status(), !accepted.data().path("versionId").asString().equals(version),
            accepted.data().equals(latest.data().path("template").path("version")),
            mismatched.status(), mismatched.code()))
            .isEqualTo("""
                no key: 200 true
                stale service: 409 VERSION_CONFLICT
                identical other write: 201; original key lookup: 200 true
                stale: 409 VERSION_CONFLICT
                confirmed: 200 same=true; replay: 201 same=true
                accepted: 201 different=true and current=true
                mismatched: 422 IDEMPOTENCY_KEY_REUSED
                """);
    }

    @Test
    void exceptionChangesStartAtSaveTimeAndTemplateSaveDoesNotCutTheException() throws Exception {
        initialize("UTC", "00:00");
        String study = builtin("STUDY");
        String sleep = builtin("SLEEP");
        String work = builtin("WORK");
        saveTemplate("base", study, "00:00", "00:00");
        clock("2026-03-08T08:30:00Z");
        String date = "2026-03-08";
        Observation created = request(write(post(EXCEPTIONS), "sleep-from-save", """
            {"businessDate":"%s","slots":[{"start":null,"end":{"local":"%sT10:00"},
              "activityTagId":"%s","fixedOccupied":true}]}
            """.formatted(date, date, sleep)));
        String path = EXCEPTIONS + "/" + created.data().path("exceptionId").asString();
        clock("2026-03-08T09:00:00Z");
        Observation template = saveTemplate("while-exception", work, "00:00", "00:00");
        JsonNode during = effective(date, date).path(0);
        clock("2026-03-08T10:30:00Z");
        Observation invalid = request(write(put(path), "overlap",
            """
                {"baseVersion":0,"slots":[{"start":null,"end":{"local":"%1$sT12:00"},"activityTagId":"%2$s","fixedOccupied":false},
                     {"start":{"local":"%1$sT11:00"},"end":null,"activityTagId":"%2$s","fixedOccupied":false}]}
                """
                .formatted(date, study)));
        Observation changed = request(write(put(path), "empty-exception", """
            {"baseVersion":0,"slots":[]}
            """));
        clock("2026-03-08T12:00:00Z");
        Observation removed = request(write(delete(path).param("baseVersion", "1"), "stop-exception", null));
        JsonNode day = effective(date, date).path(0);
        Observation recreated = request(write(post(EXCEPTIONS), "recreate-exception",
            "{\"businessDate\":\"" + date + "\",\"slots\":[]}"));

        assertThat("""
            created: %d at=%s
            save: %d at=%s
            during: %s
            edits: %d/%s/%s %d/%s %d
            after: %s
            budget: %d allocatable/%d fixed
            recreated: %d distinct=%b
            """.formatted(
            created.status(), created.data().path("effectiveAt").asString(),
            template.status(), template.data().path("effectiveAt").asString(),
            namedSlots(during),
            invalid.status(), invalid.code(), invalid.body().path("coverageIssues").path(0).path("kind").asString(),
            changed.status(), changed.data().path("effectiveAt").asString(), removed.status(), namedSlots(day),
            day.path("budget").path("allocatableMinutes").asInt(),
            day.path("budget").path("fixedOccupiedMinutes").asInt(),
            recreated.status(), !recreated.data().path("exceptionId").equals(created.data().path("exceptionId"))))
            .isEqualTo(
                """
                    created: 201 at=2026-03-08T08:30:00Z
                    save: 201 at=2026-03-08T09:00:00Z
                    during: [00:00–08:30 BASE_TEMPLATE 学习, 08:30–10:00 EXCEPTION 睡眠, 10:00–00:00 UNSCHEDULED]
                    edits: 422/SCHEDULE_COVERAGE_INVALID/OVERLAP 200/2026-03-08T10:30:00Z 200
                    after: [00:00–08:30 BASE_TEMPLATE 学习, 08:30–10:00 EXCEPTION 睡眠, 10:00–10:30 UNSCHEDULED, 10:30–12:00 UNSCHEDULED, 12:00–00:00 BASE_TEMPLATE 工作]
                    budget: 1230 allocatable/90 fixed
                    recreated: 201 distinct=true
                    """);
    }

    @Test
    void replacingAndCancellingPendingSettingsPreservesOriginalWriteOutcomes() throws Exception {
        initialize("UTC", "00:00");
        ObjectNode initial = json.createObjectNode().put("boundaryTime", "02:00").put("zoneId", "UTC");
        Observation immediate = request(saveBoundary(initial, request(get(SETTINGS)).data(), "initial"));
        pinCurrentBoundary();
        JsonNode before = request(get(SETTINGS)).data();
        Observation noChange = request(saveBoundary(initial, before, "unchanged"));
        ObjectNode first = initial.deepCopy().put("boundaryTime", "03:00");
        Observation arranged = request(saveBoundary(first, before, "arrange"));
        JsonNode pending = request(get(SETTINGS)).data();
        ObjectNode second = initial.deepCopy().put("boundaryTime", "04:00");
        Observation stale = request(saveBoundary(second, before, "stale"));
        Observation replaced = request(saveBoundary(second, pending, "replace"));
        JsonNode revised = request(get(SETTINGS)).data();
        Observation cancelled = request(saveBoundary(initial, revised, "cancel"));
        JsonNode after = request(get(SETTINGS)).data();
        Observation replay = request(saveBoundary(first, before, "arrange"));
        Observation cancellationReplay = request(saveBoundary(initial, revised, "cancel"));
        Observation reused = request(saveBoundary(second, before, "arrange"));
        Observation staleAfterCancellation = request(saveBoundary(second, before, "aba"));

        assertThat("""
            immediate: %s
            unchanged: %d/%s
            arranged: %s
            pending: current=%s saved=%s
            stale: %d/%s version=%b
            replaced: %s saved=%s
            cancelled: %s saved=%s
            replay: %s / %s
            reused: %d/%s
            stale after cancellation: %d/%s
            """.formatted(
            boundaryResult(immediate),
            noChange.status(), noChange.code(),
            boundaryResult(arranged),
            pending.path("current").path("boundaryTime").asString(),
            pending.path("lastSaved").path("boundaryTime").asString(),
            stale.status(), stale.code(), stale.body().path("currentVersion").equals(pending.path("version")),
            boundaryResult(replaced), revised.path("lastSaved").path("boundaryTime").asString(),
            boundaryResult(cancelled), after.path("lastSaved").path("boundaryTime").asString(),
            boundaryResult(replay), boundaryResult(cancellationReplay), reused.status(), reused.code(),
            staleAfterCancellation.status(), staleAfterCancellation.code()))
            .isEqualTo("""
                immediate: 200/IMMEDIATE/2026-03-07
                unchanged: 409/NO_CHANGE
                arranged: 200/SCHEDULED/2026-03-08
                pending: current=02:00 saved=03:00
                stale: 409/VERSION_CONFLICT version=true
                replaced: 200/SCHEDULED/2026-03-08 saved=04:00
                cancelled: 200/CANCELLED/2026-03-08 saved=02:00
                replay: 200/SCHEDULED/2026-03-08 / 200/CANCELLED/2026-03-08
                reused: 422/IDEMPOTENCY_KEY_REUSED
                stale after cancellation: 409/VERSION_CONFLICT
                """);
    }

    @Test
    void invalidTransitionsAndFixedPendingDaysKeepTheSavedConfiguration() throws Exception {
        initialize("UTC", "00:00");
        ObjectNode current = json.createObjectNode().put("zoneId", "Etc/GMT+12").put("boundaryTime", "23:00");
        request(saveBoundary(current, request(get(SETTINGS)).data(), "initial-zone"));
        pinCurrentBoundary();
        JsonNode before = request(get(SETTINGS)).data();
        ObjectNode next = json.createObjectNode().put("zoneId", "Etc/GMT+12").put("boundaryTime", "22:00");
        Observation scheduled = request(saveBoundary(next, before, "future-zone"));
        JsonNode pending = request(get(SETTINGS)).data();
        ObjectNode invalid = json.createObjectNode().put("zoneId", "Pacific/Kiritimati").put("boundaryTime", "00:00");
        Observation rejected = request(saveBoundary(invalid, pending, "invalid-zone"));
        JsonNode afterRejection = request(get(SETTINGS)).data();

        String future = scheduled.data().path("effectiveFromDate").asString();
        Observation draft = createDraft(future, "fix-pending-day", """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":null,"unscheduledTasks":[],"items":[]}
            """);
        ObjectNode replacement = next.deepCopy().put("boundaryTime", "21:00");
        Observation frozenCancellation = request(saveBoundary(current, pending, "cancel-fixed"));
        Observation frozenReplacement = request(saveBoundary(replacement, pending, "replace-fixed"));
        JsonNode fixed = request(get(SETTINGS)).data();

        clock("2026-03-08T11:00:00Z");
        JsonNode activated = request(get(SETTINGS)).data();
        Observation stale = request(saveBoundary(current, pending, "stale-cancellation"));
        Observation replay = request(saveBoundary(next, before, "future-zone"));

        assertThat("""
            geometric transition: %d/%s saved=%s same version=%b
            fixed pending: %d/%s %d/%s %d/%s saved=%s same version=%b day=%d
            activated: %s current=%s new version=%b
            stale cancellation: %d/%s
            original: %s replay: %s
            """.formatted(
            rejected.status(), rejected.code(), afterRejection.path("lastSaved").path("boundaryTime").asString(),
            pending.path("version").equals(afterRejection.path("version")),
            draft.status(), future, frozenCancellation.status(), frozenCancellation.code(),
            frozenReplacement.status(), frozenReplacement.code(),
            fixed.path("lastSaved").path("boundaryTime").asString(),
            pending.path("version").equals(fixed.path("version")),
            fixed.path("nextBusinessDay").path("durationMinutes").asInt(),
            businessDate(activated), activated.path("current").path("boundaryTime").asString(),
            !activated.path("version").equals(pending.path("version")), stale.status(), stale.code(),
            boundaryResult(scheduled), boundaryResult(replay)))
            .isEqualTo(
                """
                    geometric transition: 409/INVALID_INTERVAL saved=22:00 same version=true
                    fixed pending: 201/2026-03-07 409/INVALID_INTERVAL 409/INVALID_INTERVAL saved=22:00 same version=true day=1380
                    activated: 2026-03-07 current=22:00 new version=true
                    stale cancellation: 409/VERSION_CONFLICT
                    original: 200/SCHEDULED/2026-03-07 replay: 200/SCHEDULED/2026-03-07
                    """);
    }

    @Test
    void legacyCancellationRevalidatesScheduleExceptions() throws Exception {
        initialize("UTC", "01:30");
        pinCurrentBoundary();
        ObjectNode original = json.createObjectNode().put("zoneId", "UTC").put("boundaryTime", "01:30");
        ObjectNode next = original.deepCopy().put("boundaryTime", "02:00");
        request(saveBoundary(next, request(get(SETTINGS)).data(), "schedule-whole-hour"));
        JsonNode pending = request(get(SETTINGS)).data();

        ObjectNode invalid = original.deepCopy().put("zoneId", "Etc/UTC");
        Observation wrongZone = request(saveBoundary(invalid, pending, "legacy-other-zone"));
        Observation future = request(write(post(EXCEPTIONS), "future-exception", """
            {"businessDate":"2026-03-08","slots":[
              {"start":null,"end":{"local":"2026-03-09T01:45"},"activityTagId":"%1$s","fixedOccupied":true},
              {"start":{"local":"2026-03-09T01:45"},"end":null,"activityTagId":"%1$s","fixedOccupied":true}]}
            """.formatted(builtin("SLEEP"))));
        Observation rejected = request(saveBoundary(original, pending, "cancel-to-legacy"));
        JsonNode afterFailure = request(get(SETTINGS)).data();
        request(write(delete(EXCEPTIONS + "/" + future.data().path("exceptionId").asString())
            .param("baseVersion", "0"), "remove-future-exception", null));
        Observation cancelled = request(saveBoundary(original, pending, "cancel-to-legacy"));
        JsonNode afterCancellation = request(get(SETTINGS)).data();

        assertThat("""
            legacy in another zone: %d/%s
            exception creation: %d
            cancellation rejected: %d/%s affected=%s saved=%s same version=%b
            cancellation after removal: %s saved=%s
            """.formatted(wrongZone.status(), wrongZone.code(), future.status(), rejected.status(), rejected.code(),
            rejected.body().path("affectedDates"), afterFailure.path("lastSaved").path("boundaryTime").asString(),
            pending.path("version").equals(afterFailure.path("version")), boundaryResult(cancelled),
            afterCancellation.path("lastSaved").path("boundaryTime").asString()))
            .isEqualTo(
                """
                    legacy in another zone: 400/VALIDATION_FAILED
                    exception creation: 201
                    cancellation rejected: 409/SCHEDULE_EXCEPTION_INVALID affected=["2026-03-08"] saved=02:00 same version=true
                    cancellation after removal: 200/CANCELLED/2026-03-08 saved=01:30
                    """);
    }

    private void pinCurrentBoundary() throws Exception {
        JsonNode current = request(get(SETTINGS)).data();
        request(write(post("/api/days/" + businessDate(current) + "/unplanned-activities"), "fix-current", """
            {"name":"固定当前业务日","activityTagId":"%s"}
            """.formatted(builtin("SLEEP"))));
    }

    private static String boundaryResult(Observation result) {
        return "%d/%s/%s".formatted(result.status(), result.data().path("outcome").asString(),
            result.data().path("effectiveFromDate").asString());
    }

    @Test
    void initialBoundaryReplacementMovesTodayAndPreservesFutureAnchors() throws Exception {
        initialize("UTC", "00:00");
        String sleep = builtin("SLEEP");
        String future = "2026-03-08";
        String exception = """
            {"businessDate":"%s","slots":[{"start":null,"end":null,"activityTagId":"%s","fixedOccupied":true}]}
            """.formatted(future, sleep);
        clock("2026-03-07T23:00:00Z");
        Observation created = request(write(post(EXCEPTIONS), "future-anchors", exception));
        clock("2026-03-08T04:30:00Z");
        ObjectNode change = json.createObjectNode().put("boundaryTime", "04:00").put("zoneId", "America/New_York");
        Observation confirmed = request(saveBoundary(change, request(get(SETTINGS)).data(), "initial-replacement"));
        JsonNode settings = request(get(SETTINGS)).data();
        JsonNode affected = effective(future, future).path(0);

        assertThat("""
            before: %d at=%s
            write: %s today=%s current=%s saved=%s
            anchors: %s–%s fixed=%d
            """.formatted(
            created.status(), created.data().path("effectiveAt").asString(),
            boundaryResult(confirmed), businessDate(settings), settings.path("current").path("boundaryTime").asString(),
            settings.path("lastSaved").path("boundaryTime").asString(), affected.path("startAt").asString(),
            affected.path("endAt").asString(),
            affected.path("budget").path("fixedOccupiedMinutes").asInt()))
            .isEqualTo("""
                before: 201 at=2026-03-08T00:00:00Z
                write: 200/IMMEDIATE/2026-03-07 today=2026-03-07 current=04:00 saved=04:00
                anchors: 2026-03-08T04:00:00-04:00–2026-03-09T04:00:00-04:00 fixed=1440
                """);
    }

    @Test
    void crossBoundaryTemplateUsesBusinessDayAndKeepsContinuationTimes() throws Exception {
        initialize("America/New_York", "00:00");
        saveTemplate("overnight", builtin("SLEEP"), "23:00", "07:00");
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
    void emptyWeekdayOverrideStopsThePreviousNightContinuation() throws Exception {
        initialize("UTC", "00:00");
        ObjectNode base = template(builtin("SLEEP"), "23:00", "07:00");
        base.withArray("weekdayOverrides").addObject().put("weekday", 2).putArray("slots");
        request(write(put(TEMPLATE), "weekend-gap", base.toString()));
        JsonNode day = effective("2026-03-09", "2026-03-10");
        JsonNode mondayEnd = day.path(0).path("slots").path(2);
        JsonNode tuesdayStart = day.path(1).path("slots").path(0);

        assertThat("""
            monday: %s/%s
            tuesday: %s/%s
            """.formatted(mondayEnd.path("activityTag").path("name").asString(), mondayEnd.path("continuesUntil"),
            tuesdayStart.path("source").asString(), tuesdayStart.path("continuedFrom")))
            .isEqualTo("""
                monday: 睡眠/null
                tuesday: UNSCHEDULED/null
                """);
    }

    @Test
    void boundaryChangeReanchorsLegacyDeferredTemplateAndProtectsItsTag() throws Exception {
        initialize("UTC", "00:00");
        clock("2026-03-08T09:00:00Z");
        saveTemplate("base", builtin("STUDY"), "00:00", "00:00");
        Observation tag = request(write(post(TAGS), "pending-tag", """
            {"name":"项目开发","category":"TASK","colorKey":"work"}
            """));
        String tagId = tag.data().path("activityTagId").asString();
        Observation deferred = saveTemplate("deferred", tagId, "00:00", "00:00");
        // 恢复旧版「保持旧作息」写入的切换时刻，通过 HTTP 验证已有数据。
        jdbc.update("UPDATE schedule_template_version SET effective_at = ? WHERE id = ?",
            Instant.parse("2026-03-09T00:00:00Z").toEpochMilli(), deferred.data().path("versionId").asLong());
        JsonNode original = request(get("/api/schedule")).data().path("template");
        Observation disabled = request(write(post(TAGS + "/" + tagId + "/disable"), "disable-pending-tag", """
            {"baseVersion":0}
            """));
        ObjectNode change = json.createObjectNode().put("boundaryTime", "04:00").put("zoneId", "UTC");
        Observation updated = request(saveBoundary(change, request(get(SETTINGS)).data(), "change-initial-boundary"));
        JsonNode days = effective("2026-03-08", "2026-03-09");
        JsonNode reanchored = request(get("/api/schedule")).data().path("template").path("version");

        assertThat("""
            saved template: %s effective=%s
            disable: %d %s %s
            boundary: %d
            first: %s
            next: %s
            reanchored: %s
            """.formatted(
            original.path("baseSlots").path(0).path("activityTag").path("name").asString(),
            original.path("version").path("effectiveAt").asString(),
            disabled.status(), disabled.code(), disabled.body().path("activityTagReferences"),
            updated.status(), namedSlots(days.path(0)), namedSlots(days.path(1)),
            reanchored.path("effectiveAt").asString()))
            .isEqualTo(
                """
                    saved template: 项目开发 effective=2026-03-09T00:00:00Z
                    disable: 409 ACTIVITY_TAG_IN_USE {"exceptionDates":[],"pendingTemplateSlotCount":1,"weekTemplateSlotCount":0}
                    boundary: 200
                    first: [04:00–09:00 UNSCHEDULED, 09:00–00:00 BASE_TEMPLATE 学习, 00:00–04:00 BASE_TEMPLATE 学习]
                    next: [04:00–00:00 BASE_TEMPLATE 项目开发, 00:00–04:00 BASE_TEMPLATE 项目开发]
                    reanchored: 2026-03-09T04:00:00Z
                    """);
    }

    @Test
    void futureExceptionFollowsAnEarlierReplacedBoundary() throws Exception {
        initialize("UTC", "04:00");
        String future = "2026-03-08";
        Observation original = request(write(post(EXCEPTIONS), "future-earlier", """
            {"businessDate":"%s","slots":[{"start":null,"end":null,"activityTagId":"%s","fixedOccupied":true}]}
            """.formatted(future, builtin("SLEEP"))));
        ObjectNode change = json.createObjectNode().put("boundaryTime", "00:00").put("zoneId", "UTC");
        Observation updated = request(saveBoundary(change, request(get(SETTINGS)).data(), "advance-future-boundary"));
        JsonNode effective = effective(future, future).path(0);

        assertThat("""
            original: %s
            replacement: %d %s
            """.formatted(original.data().path("effectiveAt").asString(), updated.status(), namedSlots(effective)))
            .isEqualTo("""
                original: 2026-03-08T04:00:00Z
                replacement: 200 [00:00–00:00 EXCEPTION 睡眠]
                """);
    }

    @Test
    void schedulePatchesRetainOmittedFieldsAndRejectExplicitNull() throws Exception {
        initialize("America/New_York", "02:00");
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
        initialize("America/New_York", "02:00");
        // 通过已经运行 V1 的库准备早期版本曾允许写入的非整点配置。
        jdbc.update("""
            INSERT INTO day_boundary_setting (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
            SELECT id + 1, '2026-10-31', '01:30', zone_id, operation_id, created_at FROM day_boundary_setting
            """);
        JsonNode tags = request(get(TAGS)).data().path("items");
        String study = id(tags, "STUDY");
        String sleep = id(tags, "SLEEP");
        saveTemplate("overlap-template", study, "00:00", "00:00");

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
        createDraft("2026-11-01", "fix-today",
            """
                {"draftId":null,"baseDraftVersion":null,"aiSummary":null,"unscheduledTasks":[],"items":[]}
                """);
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
                    invalid transition: 409/SCHEDULE_EXCEPTION_INVALID/["2026-11-02"]
                    draft keeps version: 201/true
                    deferred: 200/SCHEDULED/2026-11-03
                    pins: 201/201 2026-10-29..2026-11-07 count=10 gaps=0 legacy-interval=true current=01:00
                    """);
    }

    private String observeBoundaryChangeAfterTomorrowIsFixed(String sleep) throws Exception {
        Observation future = request(write(post(EXCEPTIONS), "future", """
            {"businessDate":"2026-11-02","slots":[
              {"start":null,"end":{"local":"2026-11-03T01:15"},"activityTagId":"%1$s","fixedOccupied":true},
              {"start":{"local":"2026-11-03T01:15"},"end":null,"activityTagId":"%1$s","fixedOccupied":true}]}
            """.formatted(sleep)));
        ObjectNode change = json.createObjectNode().put("boundaryTime", "01:00").put("zoneId", "America/New_York");
        JsonNode before = request(get(SETTINGS)).data();
        Observation rejected = request(saveBoundary(change, before, "invalid-boundary"));
        request(write(delete(EXCEPTIONS + "/" + future.data().path("exceptionId").asString()).param("baseVersion", "0"),
            "remove-future", null));

        Observation draft = createDraft("2026-11-02", "fix-tomorrow", """
            {"draftId":null,"baseDraftVersion":null,"aiSummary":"验证业务日期","unscheduledTasks":[],"items":[]}
            """);
        JsonNode afterDraft = request(get(SETTINGS)).data();
        Observation confirmed = request(saveBoundary(change, before, "valid-boundary"));

        return """
            invalid transition: %d/%s/%s
            draft keeps version: %d/%b
            deferred: %s
            """.formatted(rejected.status(), rejected.code(), rejected.body().path("affectedDates"),
            draft.status(), before.path("version").equals(afterDraft.path("version")), boundaryResult(confirmed));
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

    private static List<String> namedSlots(JsonNode day) {
        return day.path("slots").valueStream().map(slot -> {
            String label = slot.path("activityTag").path("name").asString("");
            String text = slot.path("startLocal").asString().substring(11)
                + "–" + slot.path("endLocal").asString().substring(11) + " " + slot.path("source").asString();
            return label.isEmpty() ? text : text + " " + label;
        }).toList();
    }

    private JsonNode effective(String from, String to) throws Exception {
        return request(get(EFFECTIVE).param("from", from).param("to", to)).data().path("days");
    }

    private ObjectNode slot(String tag, String start, String end) {
        return json.createObjectNode().put("startTime", start).put("endTime", end)
            .put("activityTagId", tag).put("fixedOccupied", false);
    }

    private ObjectNode template(String tag, String start, String end) {
        ObjectNode result = json.createObjectNode();
        result.putArray("baseSlots").add(slot(tag, start, end));
        result.putArray("weekdayOverrides");
        return result;
    }

    private Observation saveTemplate(String key, String tag, String start, String end) throws Exception {
        return request(write(put(TEMPLATE), key, template(tag, start, end).toString()));
    }

    private MockHttpServletRequestBuilder saveBoundary(ObjectNode change, JsonNode settings, String key) {
        return write(put(SETTINGS), key, change.deepCopy().set("baseVersion", settings.path("version")).toString());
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

    private void initialize(String zone, String boundary) throws Exception {
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), zone, boundary);
        csrf = mvc.perform(get("/api/health").servletPath("/api/health").header("Host", HOST))
            .andReturn().getResponse().getCookie("XSRF-TOKEN");
        if (csrf == null) {
            throw new IllegalStateException("健康检查没有发放 CSRF Cookie");
        }
    }

    private String builtin(String code) throws Exception {
        return id(request(get(TAGS)).data().path("items"), code);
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
        return new Observation(result.getResponse().getStatus(), result.getResponse().getContentType(),
            json.readTree(result.getResponse().getContentAsByteArray()));
    }

    /**
     * 作息请求的 HTTP 状态码与 JSON 响应体，并提供成功响应的数据访问。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Observation(int status, String contentType, JsonNode body) {
        JsonNode data() {
            return body.path("data");
        }

        String code() {
            return body.path("code").asString();
        }
    }
}
