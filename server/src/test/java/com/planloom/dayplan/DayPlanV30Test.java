package com.planloom.dayplan;

import com.planloom.IsolatedWorkspace;
import com.planloom.common.exception.RefTargetType;
import com.planloom.config.FileClockTestConfig;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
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
class DayPlanV30Test {
    private static final String TODAY = "2026-11-19";

    @TempDir
    static Path root;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    JdbcTemplate db;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createTempDirectory(root, "app");
        Files.writeString(home.resolve("test-clock.json"),
            """
                {"mode":"FIXED","instant":"2026-11-19T22:00:00Z"}
                """);
        IsolatedWorkspace.configure(properties, home);
    }

    @Test
    void publishesAtomicallyAndWarnsAboutConflictsInBothDirections() throws Exception {
        db.update("UPDATE activity_tag SET include_in_plan=1 WHERE builtin_code='MEAL'");
        db.update("""
            INSERT INTO schedule_template_slot (start_time,end_time,activity_tag_id,fixed_occupied)
            SELECT '11:00','11:30',id,1 FROM activity_tag WHERE builtin_code='SLEEP'
            """);
        db.update("""
            INSERT INTO schedule_template_slot (start_time,end_time,activity_tag_id,fixed_occupied)
            SELECT '11:30','12:00',id,0 FROM activity_tag WHERE builtin_code='FREE'
            """);
        String future = "2026-12-05";
        String next = "2026-12-06";
        String start = future + "T23:45";
        String end = next + "T12:00";
        String life = life(start, end);
        send(post(day(future) + "/plan"), "{\"items\":[" + life + ","
            + life(next + "T12:00", next + "T13:00") + "]}", 422);
        assertThat(send(get(day(future)), null, 200).hasNonNull("formalPlan")).isFalse();
        assertThat(count("SELECT count(*) FROM plan_item")).isZero();
        send(post(day(future) + "/plan"), "{\"items\":[" + life + "]}", 201);
        send(post(day(future) + "/plan"), "{\"items\":[]}", 409);
        send(post(day(next) + "/plan"), "{\"items\":[]}", 201);
        JsonNode later = send(post(day(next) + "/plan-items"),
            life(next + "T11:00", next + "T12:15"), 201);
        String id = later.path("planItemId").asString();
        assertThat(conflicts(later)).contains("TIME_OVERLAP", "FIXED_OCCUPATION", "SLEEP_OR_FREE_TIME");
        JsonNode earlier = send(get(day(future)), null, 200).path("items").get(0);
        assertThat(conflicts(earlier)).contains("TIME_OVERLAP");
        String path = item(id);
        JsonNode replaced = send(patch(path), "{\"timeRange\":" + range(next + "T12:00", next + "T12:30") + "}", 200);
        assertThat(conflicts(replaced)).doesNotContain("TIME_OVERLAP");
        assertThat(send(get(day(future)), null, 200).path("items").get(0).path("timeRange"))
            .isEqualTo(earlier.path("timeRange"));
        assertThat(send(delete(path), null, 200).path("itemCount").asInt()).isZero();
        assertThat(send(get(day(next)), null, 200).path("formalPlan").path("publishedAt").isString()).isTrue();
        send(post(day(TODAY) + "/plan"), "{\"items\":[]}", 201);
        send(post(day("2026-11-18") + "/plan"), "{\"items\":[]}", 409);
    }

    @Test
    void concurrentPublicationCommitsExactlyOnePlan() throws Exception {
        String path = day(TODAY) + "/plan";
        db.update("UPDATE activity_tag SET include_in_plan=1 WHERE builtin_code='MEAL'");
        String morning = life(TODAY + "T08:00", TODAY + "T09:00");
        String afternoon = life(TODAY + "T16:00", TODAY + "T17:00");
        CyclicBarrier start = new CyclicBarrier(2);
        try (ExecutorService workers = new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(2), Thread.ofPlatform().name("publish-plan-", 0).factory())) {
            Future<MockHttpServletResponse> first = workers.submit(() -> publishAfter(start, path, morning));
            Future<MockHttpServletResponse> second = workers.submit(() -> publishAfter(start, path, afternoon));
            MockHttpServletResponse alpha = first.get(10, TimeUnit.SECONDS);
            MockHttpServletResponse beta = second.get(10, TimeUnit.SECONDS);
            assertThat(List.of(alpha.getStatus(), beta.getStatus())).containsExactlyInAnyOrder(201, 409);
            MockHttpServletResponse winner = alpha.getStatus() == 201 ? alpha : beta;
            MockHttpServletResponse loser = alpha.getStatus() == 409 ? alpha : beta;
            assertThat(json.readTree(loser.getContentAsByteArray()).path("code").asString())
                .isEqualTo("PLAN_ALREADY_PUBLISHED");
            assertThat(count("SELECT count(*) FROM plan_item")).isEqualTo(1);
            assertThat(send(get(day(TODAY)), null, 200).path("items"))
                .isEqualTo(json.readTree(winner.getContentAsByteArray()).at("/data/items"));
        }
    }

    private MockHttpServletResponse publishAfter(CyclicBarrier start, String path, String item) throws Exception {
        start.await(5, TimeUnit.SECONDS);
        return mvc.perform(post(path).header("Host", "localhost").header("X-Planloom-Request", "1")
            .contentType(MediaType.APPLICATION_JSON).content("{\"items\":[" + item + "]}")).andReturn().getResponse();
    }

    @Test
    void materializesEarlierDestinationWhenTheFirstPublishedDayIsInTheFuture() throws Exception {
        db.update("UPDATE activity_tag SET include_in_plan=1 WHERE builtin_code='MEAL'");
        db.update("UPDATE day_boundary_setting SET zone_id='UTC', boundary_time='04:00'");
        String first = "2026-11-23";
        String earlier = "2026-11-22";
        String later = "2026-11-26";
        String morning = life(first + "T04:30", first + "T05:00");
        JsonNode firstItem = send(post(day(first) + "/plan"), "{\"items\":[" + morning + "]}", 201)
            .path("items").get(0);
        JsonNode laterItem = send(post(day(later) + "/plan"),
            "{\"items\":[" + life(later + "T09:00", later + "T10:00") + "]}", 201).path("items").get(0);
        assertThat(db.queryForObject("SELECT MIN(business_date) FROM business_day", String.class)).isEqualTo(first);

        send(put("/api/settings/business-day"), """
            {"zoneId":"UTC","boundaryTime":"06:00"}
            """, 200);

        JsonNode newDay = send(get(day(earlier)), null, 200);
        assertThat(newDay.hasNonNull("formalPlan")).isTrue();
        JsonNode moved = newDay.path("items").get(0);
        assertThat(moved.path("planItemId")).isEqualTo(firstItem.path("planItemId"));
        assertThat(moved.path("timeRange")).isEqualTo(firstItem.path("timeRange"));
        assertThat(send(get(day(first)), null, 200).path("items").size()).isZero();
        JsonNode kept = send(get(day(later)), null, 200).path("items").get(0);
        assertThat(kept.path("planItemId")).isEqualTo(laterItem.path("planItemId"));
        assertThat(kept.path("timeRange")).isEqualTo(laterItem.path("timeRange"));
    }

    @Test
    void validatesReferencesAndStrongDependenciesWithoutBlockingTaskStateOrEarlyReview() throws Exception {
        db.update("INSERT INTO task (id,name,status,created_at,updated_at) VALUES (1,'暂停任务','PAUSED',0,0)");
        db.update("INSERT INTO task (id,name,status,created_at,updated_at) VALUES (2,'已取消任务','CANCELLED',0,0)");
        db.update("INSERT INTO task_dependency (task_id,depends_on_task_id,created_at) VALUES (1,2,0)");
        db.update("""
            INSERT INTO review_sequence (id,task_id,base_business_date,interval_days,created_at,updated_at)
            VALUES (1,1,'2026-11-19','[3,5,7,14,30]',0,0)
            """);
        String path = day(TODAY);
        send(post(path + "/plan"), "{\"items\":[]}", 201);
        String regular = task("TASK", "1", "");
        assertThat(send(post(path + "/plan-items"), regular, 422).path("code").asString())
            .isEqualTo("SCHEDULING_CONFLICTS");
        String bridge = "{\"kind\":\"ADD\",\"item\":" + regular + "}";
        assertThat(send(post(path + "/plan-item-changes"), bridge, 422).path("code").asString())
            .isEqualTo("SCHEDULING_CONFLICTS");
        send(post(path + "/plan-items"), task("TASK", "2", ""), 201);
        db.update("UPDATE task SET status='COMPLETED',completed_business_date=? WHERE id=2", TODAY);
        send(post(path + "/plan-items"), task("TASK", "2", ""), 201);
        JsonNode item = send(post(path + "/plan-item-changes"), bridge, 200).path("item");
        assertThat(item.path("title").asString()).isEqualTo("暂停任务");
        String review = ",\"review\":{\"reviewSequenceId\":\"1\",\"round\":1}";
        JsonNode early = send(post(path + "/plan-items"), task("REVIEW", "1", review), 201);
        assertThat(early.path("review").path("dueDate").asString()).isEqualTo("2026-11-22");
        send(post(path + "/plan-items"), task("REVIEW", "2", review), 422);
        send(post(path + "/plan-items"), task("TASK", "123", ""), 422);
        db.update("UPDATE plan_item SET task_name='历史任务',task_id=NULL WHERE id=?", item.path("planItemId").asString());
        assertThat(send(get(path), null, 200).path("items").valueStream()
            .map(row -> row.path("title").asString()).toList()).contains("历史任务");
    }

    @Test
    void showsTheSameQuickFeedbackInThePlanAndTaskHistory() throws Exception {
        db.update("INSERT INTO task (id,name,status,created_at,updated_at) VALUES (1,'测试任务','TODO',0,0)");
        String path = day(TODAY);
        String plan = "{\"items\":[" + task("TASK", "1", "") + "]}";
        String id = send(post(path + "/plan"), plan, 201).path("items").get(0).path("planItemId").asString();
        db.update("""
            UPDATE plan_item SET time_long=1, reasonable_minutes=20, not_now=1, reconsider_date=?, updated_at=123
            WHERE id=?
            """, TODAY, id);

        JsonNode onPlan = send(get(path), null, 200).path("items").get(0).path("execution").path("quickFeedback");
        JsonNode history = send(get("/api/tasks/1"), null, 200).path("recentExecutionDays").get(0);
        JsonNode onTask = history.path("entries").get(0).path("quickFeedback");
        assertThat(onPlan.valueStream().map(row -> row.path("kind").asString()).toList())
            .containsExactly("TIME_LONG", "NOT_NOW");
        assertThat(onTask).isEqualTo(onPlan);
        assertThat(onTask.get(0).path("reasonableMinutes").asInt()).isEqualTo(20);
        assertThat(onTask.get(1).path("reconsiderDate").asString()).isEqualTo(TODAY);
    }

    @Test
    void protectsLockedTimesAndEffectiveFactsWhileDeletingVoidedOnlyRows() throws Exception {
        db.update("UPDATE activity_tag SET include_in_plan=1 WHERE builtin_code='MEAL'");
        String day = day(TODAY);
        String range = range(TODAY + "T18:00", TODAY + "T19:00");
        String life = life(TODAY + "T18:00", TODAY + "T19:00");
        JsonNode saved = send(post(day + "/plan"), "{\"items\":[" + life + "]}", 201).path("items").get(0);
        String id = saved.path("planItemId").asString();
        db.update("""
            INSERT INTO execution_segment (id,plan_item_id,business_date,started_at,ended_at,created_at,updated_at)
            SELECT 1,id,business_date,start_at,start_at+1000,0,0 FROM plan_item WHERE id=?
            """, id);
        String path = item(id);
        send(patch(path), "{\"timeRange\":" + range + "}", 200);
        assertThat(send(patch(path), "{\"timeRange\":" + range(TODAY + "T19:00", TODAY + "T20:00") + "}", 409)
            .path("code").asString()).isEqualTo("PLAN_ITEM_TIME_RANGE_LOCKED");
        send(delete(path), null, 409);
        db.update("UPDATE execution_segment SET voided_at=1,void_source='SELF' WHERE id=1");
        db.update("UPDATE plan_item SET estimated_progress=0 WHERE id=?", id);
        send(delete(path), null, 409);
        db.update("UPDATE plan_item SET estimated_progress=NULL WHERE id=?", id);
        db.update("""
            INSERT INTO review_sequence (id,task_name,base_business_date,interval_days,created_at,updated_at)
            VALUES (3,'历史',?,'[1,3,7,14,30]',0,0)
            """, TODAY);
        db.update("""
            INSERT INTO review_pass (id,sequence_id,round_no,plan_item_id,actual_completion_business_date,
              batch_id,confirmed_at)
            VALUES (1,3,1,?,?,1,0)
            """, id, TODAY);
        send(delete(path), null, 409);
        db.update("DELETE FROM review_pass WHERE id=1");
        send(delete(path), null, 200);
        assertThat(count("SELECT count(*) FROM execution_segment")).isZero();
        assertThat(count("SELECT count(*) FROM plan_item")).isZero();
    }

    @ParameterizedTest
    @CsvSource({"PHASE, /phases/0/id, /phase/id", "TASK, /tasks/0/task/id, /taskId", "GOAL, /goals/0/id, /goal/id"})
    void newWorkConflictsButExistingPlansCanMoveAndStartAfterRelock(RefTargetType kind, String lockPath,
        String conflictPath)
        throws Exception {
        Route routes = route(kind);
        String predecessor = createTask("前置任务", routes.firstPhase(), false);
        String downstream = createTask("下游任务", routes.nextPhase(), false);
        if (kind == RefTargetType.TASK) {
            send(patch("/api/tasks/" + downstream), """
                {"dependencies":[{"dependsOnTaskId":"%s","unmetReason":"等待交付"}]}
                """.formatted(predecessor), 200);
        }
        String path = day(TODAY);
        String input = task("TASK", downstream, "");
        String blocker = routes.blocker() == null ? predecessor : routes.blocker();

        JsonNode initialConflict = send(post(path + "/plan"), "{\"items\":[" + input + "]}", 422);
        assertThat(initialConflict.path("code").asString()).isEqualTo("SCHEDULING_CONFLICTS");
        assertThat(initialConflict.at("/schedulingConflicts/0/dependency" + conflictPath).asString())
            .isEqualTo(blocker);
        assertThat(send(get(path), null, 200).hasNonNull("formalPlan")).isFalse();

        send(post("/api/tasks/" + predecessor + "/complete"), null, 200);
        String itemId = send(post(path + "/plan"), "{\"items\":[" + input + "]}", 201)
            .at("/items/0/planItemId").asString();
        send(post("/api/tasks/" + predecessor + "/undo-completion"), null, 200);

        JsonNode addConflict = send(post(path + "/plan-items"), input, 422);
        assertThat(addConflict.at("/schedulingConflicts/0/type").asString()).isEqualTo("DEPENDENCY_UNMET");
        assertThat(addConflict.at("/schedulingConflicts/0/dependency" + conflictPath).asString()).isEqualTo(blocker);
        assertThat(count("SELECT count(*) FROM plan_item")).isEqualTo(1);

        JsonNode moved = send(patch(item(itemId)), "{\"timeRange\":" + range(TODAY + "T16:00", TODAY + "T17:00")
            + "}", 200);
        assertThat(moved.at("/dependencyLock" + lockPath).asString()).isEqualTo(blocker);
        assertThat(moved.path("allowedActions").valueStream().map(JsonNode::asString).toList())
            .contains("START_TIMER", "EDIT_TIME_RANGE", "CHANGE_STATUS");
        assertThat(moved.path("blockedActions").valueStream().map(row -> row.path("reason").asString()).toList())
            .doesNotContain("EXECUTION_DEPENDENCY_UNMET");
        send(post(item(itemId) + "/execution/status"), """
            {"status":"IN_PROGRESS","baseVersion":%d}
            """.formatted(moved.at("/execution/version").asLong()), 200);
        JsonNode marked = send(get(path), null, 200).at("/items/0");
        assertThat(marked.at("/execution/status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(marked.at("/dependencyLock" + lockPath).asString()).isEqualTo(blocker);
        JsonNode segment = send(post(item(itemId) + "/timer"), timer(marked.at("/execution").path("version")), 201);
        assertThat(segment.path("ownerId").asString()).isEqualTo(itemId);
        send(post("/api/tasks/" + downstream + "/complete"), null, 200);
    }

    @ParameterizedTest
    @CsvSource({"PHASE, /phases/0/id", "TASK, /tasks/0/task/id", "GOAL, /goals/0/id"})
    void unplannedTimerRejectsLockedTasksAndRunningReassignmentButAllowsReview(RefTargetType kind, String lockPath)
        throws Exception {
        Route routes = route(kind);
        String phase = routes.nextPhase();
        String task = createTask("学习任务", phase, true);
        String reassignTo = createTask("候选任务", phase, false);
        String blocker = routes.blocker();
        if (kind == RefTargetType.TASK) {
            blocker = createTask("任务前置", routes.firstPhase(), false);
            String dependencies = """
                {"dependencies":[{"dependsOnTaskId":"%s","unmetReason":"等待交付"}]}
                """.formatted(blocker);
            send(patch("/api/tasks/" + task), dependencies, 200);
            send(patch("/api/tasks/" + reassignTo), dependencies, 200);
        }
        String day = day(TODAY);
        String activityApi = day + "/unplanned-activities";
        JsonNode locked = send(post(activityApi), activity("\"taskId\":\"" + task + "\","), 201);
        String lockedActivity = "/api/unplanned-activities/" + locked.path("unplannedActivityId").asString();
        assertThat(locked.at("/dependencyLock" + lockPath).asString()).isEqualTo(blocker);
        assertThat(locked.path("blockedActions").valueStream().map(row -> row.path("reason").asString()).toList())
            .contains("EXECUTION_DEPENDENCY_UNMET");
        JsonNode rejected = send(post(lockedActivity + "/timer"), timer(locked.path("version")), 409);
        assertThat(rejected.path("code").asString()).isEqualTo("EXECUTION_DEPENDENCY_UNMET");
        assertThat(rejected.at("/dependencyLock" + lockPath).asString()).isEqualTo(blocker);
        assertThat(count("SELECT count(*) FROM execution_segment")).isZero();

        String sequence = send(post("/api/tasks/" + task + "/complete"), null, 200)
            .path("reviewSequenceId").asString();
        String review = "\"review\":{\"reviewSequenceId\":\"" + sequence + "\",\"round\":1}";
        JsonNode published = send(post(day + "/plan"), "{\"items\":[" + task("REVIEW", task, "," + review)
            + "]}", 201);
        assertThat(published.at("/items/0").hasNonNull("dependencyLock")).isFalse();
        JsonNode reviewActivity = send(post(activityApi), activity("\"taskId\":\"" + task + "\"," + review + ","), 201);
        String reviewId = reviewActivity.path("unplannedActivityId").asString();
        assertThat(reviewActivity.hasNonNull("dependencyLock")).isFalse();
        send(post("/api/unplanned-activities/" + reviewId + "/timer"), timer(reviewActivity.path("version")), 201);
        JsonNode rejectedUpdate = send(patch("/api/unplanned-activities/" + reviewId), """
            {"taskId":"%s","review":null}
            """.formatted(reassignTo), 409);
        assertThat(rejectedUpdate.at("/dependencyLock" + lockPath).asString()).isEqualTo(blocker);
        JsonNode running = send(get(day), null, 200);
        assertThat(running.at("/runningTimer/ownerId").asString()).isEqualTo(reviewId);
        assertThat(running.path("unplannedActivities").valueStream()
            .filter(row -> row.path("unplannedActivityId").asString().equals(reviewId))
            .map(row -> row.at("/review/reviewSequenceId").asString()).toList()).containsExactly(sequence);
    }

    private Route route(RefTargetType kind) throws Exception {
        if (kind == RefTargetType.GOAL) {
            JsonNode first = send(post("/api/goals"), """
                {"name":"前置目标","phases":[{"clientRef":"first","name":"前置阶段"}]}
                """, 201).path("goal");
            String goalId = first.at("/goal/goalId").asString();
            JsonNode next = send(post("/api/goals"), """
                {"name":"下游目标","predecessorGoalIds":["%s"],"phases":[{"clientRef":"next","name":"下游阶段"}]}
                """.formatted(goalId), 201).path("goal");
            return new Route(first.at("/phases/0/phaseId").asString(), next.at("/phases/0/phaseId").asString(), goalId);
        }
        JsonNode goal = send(post("/api/goals"), """
            {"name":"路线顺序","phases":[
              {"clientRef":"first","name":"前置阶段"},
              {"clientRef":"next","name":"下游阶段","predecessorRefs":%s}
            ]}
            """.formatted(kind == RefTargetType.PHASE ? "[\"first\"]" : "[]"), 201).path("goal");
        String first = goal.at("/phases/0/phaseId").asString();
        return new Route(first, goal.at("/phases/1/phaseId").asString(), kind == RefTargetType.PHASE ? first : null);
    }

    private record Route(String firstPhase, String nextPhase, String blocker) {
    }

    private String createTask(String name, String phase, boolean needsReview) throws Exception {
        return send(post("/api/tasks"), """
            {"name":"%s","phaseId":"%s","needsReview":%b}
            """.formatted(name, phase, needsReview), 201).path("taskId").asString();
    }

    private String activity(String reference) {
        return "{" + reference + "\"name\":\"练习\",\"activityTagId\":\"" + tag("STUDY") + "\"}";
    }

    private static String timer(JsonNode version) {
        return "{\"baseVersion\":" + version.asLong() + "}";
    }

    private long count(String sql) {
        return db.queryForObject(sql, Long.class);
    }

    private static String day(String date) {
        return "/api/days/" + date;
    }

    private static String item(String id) {
        return "/api/plan-items/" + id;
    }

    private String life(String start, String end) {
        return "{\"kind\":\"LIFE\",\"activityTagId\":\"" + tag("MEAL") + "\",\"timeRange\":" + range(start, end) + "}";
    }

    private String task(String kind, String id, String review) {
        return "{\"kind\":\"" + kind + "\",\"taskId\":\"" + id + "\",\"activityTagId\":\"" + tag("STUDY")
            + "\",\"timeRange\":" + range(TODAY + "T18:00", TODAY + "T19:00") + review + "}";
    }

    private String tag(String code) {
        return db.queryForObject("SELECT id FROM activity_tag WHERE builtin_code=?", String.class, code);
    }

    private static String range(String start, String end) {
        return """
            {"start":{"local":"%s"},"end":{"local":"%s"}}
            """.formatted(start, end);
    }

    private static List<String> conflicts(JsonNode item) {
        return item.path("schedulingConflicts").valueStream().map(row -> row.path("type").asString()).toList();
    }

    private JsonNode send(MockHttpServletRequestBuilder request, String body, int status) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        MockHttpServletResponse response =
            mvc.perform(request.header("Host", "localhost").header("X-Planloom-Request", "1")
                .header("Origin", "http://localhost").with(servlet -> {
                    servlet.setServletPath(servlet.getRequestURI());
                    return servlet;
                })).andReturn().getResponse();
        String responseBody = response.getContentAsString();
        assertThat(response.getStatus()).as(responseBody).isEqualTo(status);
        JsonNode root = json.readTree(responseBody);
        return status < 400 ? root.path("data") : root;
    }
}
