package com.planloom.schedule;

import static com.atlassian.oai.validator.mockmvc.OpenApiValidationMatchers.openApi;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.atlassian.oai.validator.OpenApiInteractionValidator;
import com.atlassian.oai.validator.report.LevelResolver;
import com.atlassian.oai.validator.report.ValidationReport;
import jakarta.servlet.http.Cookie;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ScheduleContractTest {
    private static final String HOST = "127.0.0.1:18094";
    private static final String DATE = "2026-03-08";
    private static final String SETTINGS = "/api/settings/business-day";
    private static final String EFFECTIVE = "/api/schedule/effective";
    private static final String TEMPLATE = "/api/schedule/week-template";
    private static final String EXCEPTIONS = "/api/schedule/exceptions";
    private static final String TAGS = "/api/activity-tags";

    @TempDir static Path home;
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    private OpenApiInteractionValidator validator;
    private Cookie csrf;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry registry) throws IOException {
        Files.writeString(home.resolve("config.json"), "{\"port\":18094}");
        Files.writeString(home.resolve("test-clock.json"), """
                {"mode":"FIXED","instant":"2026-03-07T12:00:00Z"}
                """);
        registry.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void pendingTemplateAndAnchoredExceptionFollowTheBusinessDayTransition() throws Exception {
        validator = OpenApiInteractionValidator.createForSpecificationUrl(
                new ClassPathResource("openapi.yaml").getURL().toExternalForm())
                .withLevelResolver(LevelResolver.create().withLevel("validation.request", ValidationReport.Level.IGNORE).build())
                .build();
        initialize();
        var observed = new ArrayList<String>();

        var next = request(get(SETTINGS)).data().path("nextBusinessDay");
        observed.add("DST: " + next.path("businessDate").asString() + " " + next.path("durationMinutes").asInt());
        var schedule = request(get("/api/schedule")).data();
        observed.add("example: " + schedule.path("exampleTemplate").path("coverage").path("complete").asBoolean()
                + " budget=" + schedule.path("selectedDay").path("budget").path("allocatableMinutes").isNull());

        var tags = request(get(TAGS)).data().path("items");
        String sleep = id(tags, "SLEEP");
        String study = id(tags, "STUDY");
        var entries = IntStream.rangeClosed(1, 7)
                .mapToObj(weekday -> Map.of("weekday", weekday, "start", "00:00", "end", "00:00",
                        "activityTagId", study, "fixedOccupied", false)).toList();
        var proposal = json.createObjectNode();
        proposal.putNull("baseCurrentVersionId");
        proposal.putNull("basePendingVersionId");
        proposal.putNull("basePendingVersion");
        proposal.put("effectiveFromDate", DATE);
        proposal.set("slots", json.valueToTree(entries));
        var preview = request(write(post(TEMPLATE + "/preview"), null, proposal.toString()));
        proposal.put("previewBasis", preview.data().path("previewBasis").asString());
        var saved = request(write(put(TEMPLATE), "week", proposal.toString()));
        var replay = request(write(put(TEMPLATE), "week", proposal.toString()));
        var stale = request(write(put(TEMPLATE), "week-stale", proposal.toString()));
        observed.add("week: " + preview.status() + "/" + saved.status() + "/" + replay.status() + "/" + stale.code()
                + " state=" + saved.data().path("state").asString());

        var settings = request(write(patch("/api/schedule/settings"), "preferences",
                "{\"baseVersion\":0,\"focusMinutes\":45,\"researchAdviceEnabled\":true}"));
        var range = request(get(EFFECTIVE).param("from", "2026-03-07").param("to", "2026-04-06"));
        var days = range.data().path("days");
        observed.add("range: " + range.status() + " days=" + days.size() + " focus="
                + settings.data().path("focusMinutes").asInt() + " advice=" + range.data().path("researchAdviceEnabled").asBoolean()
                + " budget=" + days.path(1).path("budget").path("allocatableMinutes").asInt());

        var exceptionBody = """
                {"businessDate":"%s","slots":[{"start":null,"end":null,
                 "activityTagId":"%s","fixedOccupied":true}]}
                """.formatted(DATE, sleep);
        var gap = request(write(post(EXCEPTIONS), "gap", """
                {"businessDate":"%s","slots":[{"start":{"local":"2026-03-08T02:30"},"end":null,
                 "activityTagId":"%s","fixedOccupied":true}]}
                """.formatted(DATE, sleep)));
        var created = request(write(post(EXCEPTIONS), "exception", exceptionBody));
        String exceptionId = created.data().path("exceptionId").asString();
        var used = request(write(post(TAGS + "/" + sleep + "/disable"), "disable-used", "{\"baseVersion\":0}"));
        observed.add("exception: " + gap.code() + "/" + created.status() + "/" + used.code() + " ref="
                + used.body().path("activityTagReferences").path("exceptionDates").path(0).asString());

        String proposed = "{\"boundaryTime\":\"01:00\",\"zoneId\":\"America/New_York\"}";
        var changePreview = request(write(post(SETTINGS + "/preview"), null, proposed));
        var confirmation = (tools.jackson.databind.node.ObjectNode) json.readTree(proposed);
        confirmation.put("previewBasis", changePreview.data().path("previewBasis").asString());
        var confirmed = request(write(put(SETTINGS), "boundary", confirmation.toString()));
        var changed = request(get(EFFECTIVE).param("from", DATE).param("to", DATE)).data().path("days").path(0);
        observed.add("change: " + changePreview.status() + "/" + confirmed.status() + " valid="
                + changePreview.data().path("affectedExceptions").path(0).path("valid").asBoolean()
                + " date=" + confirmed.data().path("scheduled").path("effectiveFromDate").asString()
                + " duration=" + changed.path("budget").path("fixedOccupiedMinutes").asInt());

        var deleted = request(write(delete(EXCEPTIONS + "/" + exceptionId).param("baseVersion", "0"), "delete", null));
        var deletedReplay = request(write(delete(EXCEPTIONS + "/" + exceptionId).param("baseVersion", "0"), "delete", null));
        var recreated = request(write(post(EXCEPTIONS), "recreated", exceptionBody));
        observed.add("recreate: " + deleted.status() + "/" + deletedReplay.status() + "/" + recreated.status()
                + " new id=" + !exceptionId.equals(recreated.data().path("exceptionId").asString()));

        assertThat(String.join("\n", observed) + "\n").isEqualTo("""
                DST: 2026-03-08 1380
                example: true budget=true
                week: 200/201/201/WEEK_TEMPLATE_CHANGED state=PENDING
                range: 200 days=31 focus=45 advice=true budget=1380
                exception: INVALID_LOCAL_TIME/201/ACTIVITY_TAG_IN_USE ref=2026-03-08
                change: 200/200 valid=true date=2026-03-08 duration=1320
                recreate: 200/200/201 new id=true
                """);
    }

    private void initialize() throws Exception {
        csrf = mvc.perform(get("/api/app-shell").header("Host", HOST).header("Sec-Fetch-Site", "same-origin")
                .with(request -> {
                    request.setServletPath(request.getRequestURI());
                    return request;
                })).andReturn().getResponse().getCookie("XSRF-TOKEN");
        var space = Files.createDirectory(home.resolve("workspace"));
        var init = Map.of("name", "作息验收", "location", space.toString(),
                "zoneId", "America/New_York", "boundaryTime", "02:00");
        request(write(post("/api/setup"), null, json.writeValueAsString(init)));
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            var state = request(get("/api/setup")).data().path("status").asString();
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
        for (var tag : tags) {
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
        var result = mvc.perform(request.header("Host", HOST).header("Sec-Fetch-Site", "same-origin")
                .with(req -> {
                    req.setServletPath(req.getRequestURI());
                    return req;
                })).andReturn();
        openApi().isValid(validator).match(result);
        return new Observation(result.getResponse().getStatus(), json.readTree(result.getResponse().getContentAsByteArray()));
    }

    private record Observation(int status, JsonNode body) {
        JsonNode data() { return body.path("data"); }
        String code() { return body.path("code").asString(); }
    }
}
