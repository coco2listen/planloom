package com.planloom.task;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import com.planloom.settings.service.BusinessDayService;
import com.planloom.task.service.TaskQueryService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import javax.sql.DataSource;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.support.TransactionTemplate;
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

@SpringBootTest
@Import(FileClockTestConfig.class)
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TaskGoalV30Test {
    private static final List<String> HISTORICAL_TASK_SOURCES =
        List.of("plan_item", "unplanned_activity", "review_sequence", "item_processing_record");

    @TempDir
    static Path root;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    JdbcTemplate db;
    @Autowired
    DataSource source;
    @Autowired
    BusinessDayService days;
    @Autowired
    TransactionTemplate transaction;
    @Autowired
    TaskQueryService tasks;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        Files.writeString(home.resolve("test-clock.json"),
            """
                {"mode":"FIXED","instant":"2026-11-19T22:00:00Z"}
                """);
        IsolatedWorkspace.configure(properties, home);
    }

    @Test
    void completionAndReassignmentRecalculateTheCurrentGoalAndPhase() throws Exception {
        assertThat(source.isWrapperFor(HikariDataSource.class)).isTrue();
        JsonNode first = createGoal("第一目标");
        JsonNode second = createGoal("第二目标");
        String firstGoal = first.path("goal").path("goalId").asString();
        String firstPhase = first.path("phases").path(0).path("phaseId").asString();
        String secondGoal = second.path("goal").path("goalId").asString();
        String secondPhase = second.path("phases").path(0).path("phaseId").asString();
        String parent = createTask("父任务", "\"needsReview\":true,\"phaseId\":\"" + firstPhase + "\"");
        String child = createTask("子任务", "\"parentTaskId\":\"" + parent + "\"");
        assertThat(task(child).path("phaseId").isNull()).isTrue();
        assertThat(tasks.referenceFacts(Set.of(Long.valueOf(child))).get(Long.valueOf(child)).goalPath()).isEmpty();

        JsonNode preview = send(post("/api/tasks/" + parent + "/complete/preview"), 200).path("data");
        assertThat(preview.at("/task/id").asString()).isEqualTo(parent);
        assertThat(preview.path("incompleteDescendants").valueStream().map(row -> row.path("id").asString()).toList())
            .containsExactly(child);

        JsonNode done = send(post("/api/tasks/" + parent + "/complete"), 200).path("data");
        assertThat(done.path("completedBusinessDate").asString()).isEqualTo(days.today().toString());
        assertThat(done.has("completedAt")).isFalse();
        assertThat(done.path("reviewSequenceStarted").asBoolean()).isTrue();
        JsonNode completed = send(get("/api/goals/" + firstGoal), 200).path("data");
        assertThat(completed.path("goal").path("status").asString()).isEqualTo("COMPLETED");
        assertThat(completed.path("phases").path(0).path("tasks").path("done").asLong()).isEqualTo(1L);
        assertThat(db.queryForObject("SELECT status FROM goal WHERE id = ?", String.class, firstGoal))
            .isEqualTo("ACTIVE");
        assertThat(db.queryForObject("SELECT status FROM phase WHERE id = ?", String.class, firstPhase))
            .isEqualTo("NOT_STARTED");

        send(write(patch("/api/tasks/" + parent), "{\"phaseId\":\"" + secondPhase + "\"}"), 200);
        assertThat(send(get("/api/goals/" + firstGoal), 200).path("data").path("goal").path("status").asString())
            .isEqualTo("ACTIVE");
        assertThat(send(get("/api/goals/" + secondGoal), 200).path("data").path("goal").path("status").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(post("/api/goals/" + secondGoal + "/archive"), 200).path("data").path("status").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(post("/api/goals/" + secondGoal + "/archive"), 409).path("currentStatus").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(post("/api/goals/" + secondGoal + "/pause"), 409).path("goalStatus").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(write(post("/api/tasks"), "{\"name\":\"归档新增\",\"phaseId\":\"" + secondPhase + "\"}"), 409)
            .path("goalStatus").asString()).isEqualTo("COMPLETED");
        assertThat(send(post("/api/tasks/" + parent + "/undo-completion/preview"), 409).path("goalStatus").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(post("/api/tasks/" + parent + "/undo-completion"), 409).path("goalStatus").asString())
            .isEqualTo("COMPLETED");
        assertThat(send(write(patch("/api/tasks/" + parent), "{\"phaseId\":\"" + firstPhase + "\"}"), 409)
            .path("goalStatus").asString()).isEqualTo("COMPLETED");
        assertThat(send(post("/api/goals/" + secondGoal + "/unarchive"), 200).path("data").path("archivedAt").isNull())
            .isTrue();
        assertThat(task(child).path("phaseId").isNull()).isTrue();
    }

    @Test
    void schedulesTodoTasksInAnUnstartedPhaseUnlessDependenciesBlockThem() throws Exception {
        JsonNode goal = createGoal("未开始阶段排程");
        JsonNode phase = goal.at("/phases/0");
        assertThat(phase.path("status").asString()).isEqualTo("NOT_STARTED");
        String phaseFields = "\"phaseId\":\"" + phase.path("phaseId").asString() + "\"";
        String available = createTask("可排入日计划", phaseFields);
        String blocked = createTask("等待前置任务", phaseFields);
        send(write(patch("/api/tasks/" + blocked), """
            {"dependencies":[{"dependsOnTaskId":"%s","unmetReason":"等待交付"}]}
            """.formatted(available)), 200);

        JsonNode task = send(get("/api/tasks/" + available), 200).path("data");
        assertThat(task.at("/schedulability/result").asString()).isEqualTo("SCHEDULABLE");
        JsonNode blockedTask = send(get("/api/tasks/" + blocked), 200).path("data");
        assertThat(blockedTask.at("/schedulability/reasons").valueStream().map(JsonNode::asString).toList())
            .containsExactly("DEPENDENCY_UNMET");
        JsonNode candidates = send(get("/api/tasks?status=TODO&schedulable=true"), 200).at("/data/items");
        assertThat(candidates.valueStream().map(item -> item.path("taskId").asString()).toList())
            .contains(available).doesNotContain(blocked);
    }

    @Test
    void candidateGraphRejectsPhaseCycleAndTaskAncestorWithoutPartialWrites() throws Exception {
        JsonNode cycles = send(write(post("/api/goals"),
            """
                {"name":"循环目标","phases":[
                  {"clientRef":"a","name":"A","predecessorRefs":["b"]},
                  {"clientRef":"b","name":"B","predecessorRefs":["a"]}]}
                """), 422).path("graphViolation");
        assertThat(cycles.path("relation").asString()).isEqualTo("PHASE_PRECEDENCE");
        assertThat(cycles.path("path").size()).isEqualTo(3);
        assertThat(count("SELECT COUNT(*) FROM goal WHERE name = '循环目标'")).isZero();

        String rootId = createTask("先做", null);
        String child = createTask("再做", "\"parentTaskId\":\"" + rootId + "\"");
        JsonNode graph = send(write(patch("/api/tasks/" + child),
            """
                {"name":"不能落库","dependencies":[{"dependsOnTaskId":"%s","unmetReason":"前置资料"}]}
                """.formatted(rootId)), 422).path("graphViolation");
        assertThat(graph.path("kind").asString()).isEqualTo("ANCESTOR");
        assertThat(graph.path("path").valueStream().map(JsonNode::asString).toList()).containsExactly(child, rootId);
        assertThat(task(child).path("name").asString()).isEqualTo("再做");

        String independent = createTask("另一项任务", null);
        String predecessor = "{\"dependencies\":[{\"dependsOnTaskId\":\"%s\",\"unmetReason\":\"依赖资料\"}]}";
        send(write(patch("/api/tasks/" + rootId), predecessor.formatted(independent)), 200);
        JsonNode dependency = send(write(patch("/api/tasks/" + independent), predecessor.formatted(rootId)), 422)
            .path("graphViolation");
        assertThat(dependency.path("relation").asString()).isEqualTo("TASK_DEPENDENCY");
        assertThat(dependency.path("kind").asString()).isEqualTo("CYCLE");
        assertThat(tasks.referenceFacts(Set.of(Long.valueOf(rootId))).get(Long.valueOf(rootId)).unmetPredecessors())
            .hasSize(1);

        JsonNode parent = send(write(patch("/api/tasks/" + rootId), "{\"parentTaskId\":\"" + child + "\"}"), 422)
            .path("graphViolation");
        assertThat(parent.path("relation").asString()).isEqualTo("TASK_PARENT");
        assertThat(parent.path("kind").asString()).isEqualTo("CYCLE");
    }

    @Test
    void phasePredecessorsUseCurrentCompletionAcrossRouteChanges() throws Exception {
        JsonNode original = createGoal("阶段路线");
        String goal = original.path("goal").path("goalId").asString();
        String first = original.path("phases").path(0).path("phaseId").asString();
        String task = createTask("完成前驱", "\"phaseId\":\"" + first + "\"");
        JsonNode changed = send(write(post("/api/goals/" + goal + "/route-changes"), """
            {"edits":[
              {"kind":"ADD_PRECEDENCE","addPrecedence":{"predecessor":{"phaseId":"%s"},"successor":{"clientRef":"b"}}},
              {"kind":"ADD_PHASE","addPhase":{"clientRef":"b","name":"下一阶段","expectedDate":"2026-12-02"}},
              {"kind":"ADD_TASK","addTask":{"clientRef":"t","name":"后续任务","phase":{"clientRef":"b"}}}
            ]}
            """.formatted(first)), 200).path("data");
        JsonNode next = changed.path("phases").path(1);
        String second = next.path("phaseId").asString();
        assertThat(next.path("tasks").path("total").asLong()).isEqualTo(1L);
        assertThat(next.path("predecessorPhaseIds").path(0).asString()).isEqualTo(first);
        String start = "{\"startPhaseIds\":[\"%s\"]}".formatted(second);
        send(write(post("/api/goals/" + goal + "/phase-switches"), start), 409);
        send(post("/api/tasks/" + task + "/complete"), 200);
        assertThat(send(write(post("/api/goals/" + goal + "/phase-switches"), start), 200)
            .path("data").path("phases").path(1).path("status").asString()).isEqualTo("IN_PROGRESS");
        JsonNode rejected = send(write(patch("/api/phases/" + first),
            "{\"predecessorPhaseIds\":[\"%s\"]}".formatted(second)), 422);
        assertThat(rejected.path("graphViolation").path("relation").asString()).isEqualTo("PHASE_PRECEDENCE");
        assertThat(send(get("/api/goals/" + goal), 200).path("data").path("phases").path(0)
            .path("predecessorPhaseIds").isEmpty()).isTrue();
    }

    @Test
    void phasePrecedenceExposesActualBlockersAndReleasesDownstreamWhenSatisfied() throws Exception {
        JsonNode goal = send(write(post("/api/goals"), """
            {"name":"阶段依赖传递","phases":[
              {"clientRef":"a","name":"阶段一"},
              {"clientRef":"b","name":"阶段二","predecessorRefs":["a"]},
              {"clientRef":"c","name":"阶段三","predecessorRefs":["b"]}
            ]}
            """), 201).at("/data/goal");
        String goalId = goal.at("/goal/goalId").asString();
        String first = goal.at("/phases/0/phaseId").asString();
        String middle = goal.at("/phases/1/phaseId").asString();
        String last = goal.at("/phases/2/phaseId").asString();
        String reviewed = createTask("已提前学完", "\"phaseId\":\"%s\",\"needsReview\":true".formatted(middle));
        String downstream = createTask("仍待推进", "\"phaseId\":\"%s\"".formatted(last));
        String goalPath = "/api/goals/" + goalId;

        assertThat(send(get(goalPath), 200).at("/data/phases/0/tasks/total").asLong()).isZero();
        assertThat(send(get("/api/tasks/" + downstream), 200)
            .at("/data/unmetPredecessorPhases").valueStream().map(row -> row.path("id").asString()).toList())
            .containsExactly(first, middle);
        JsonNode completed = send(post("/api/tasks/" + reviewed + "/complete"), 200).path("data");
        String sequence = completed.path("reviewSequenceId").asString();
        assertThat(sequence).isNotBlank();
        assertThat(send(get("/api/review-rounds/due?date=2026-11-30"), 200).at("/data/items").valueStream()
            .filter(item -> item.path("reviewSequenceId").asString().equals(sequence))
            .map(item -> item.at("/reviewSchedulable/result").asString()).toList())
            .containsExactly("REVIEW_SCHEDULABLE");
        assertThat(send(get(goalPath), 200).at("/data/phases/1/status").asString()).isEqualTo("COMPLETED");

        JsonNode stage = send(get(goalPath), 200).at("/data/phases/2");
        assertThat(stage.path("unmetPredecessorPhases")).hasSize(1);
        assertThat(stage.at("/unmetPredecessorPhases/0/id").asString()).isEqualTo(first);
        assertThat(stage.at("/unmetPredecessorPhases/0/name").asString()).isEqualTo("阶段一");
        assertThat(stage.at("/unmetPredecessorPhases/0/type").asString()).isEqualTo("PHASE");
        JsonNode task = send(get("/api/tasks/" + downstream), 200).path("data");
        assertThat(task.at("/schedulability/result").asString()).isEqualTo("NOT_SCHEDULABLE");
        assertThat(task.at("/schedulability/reasons/0").asString()).isEqualTo("PHASE_PRECEDENCE_UNMET");
        assertThat(task.path("unmetPredecessorPhases")).isEqualTo(stage.path("unmetPredecessorPhases"));
        JsonNode list = send(get("/api/tasks?goalIds=" + goalId + "&status=TODO"), 200).at("/data/items");
        assertThat(list).hasSize(1);
        assertThat(list.at("/0/notSchedulableReasons/0").asString()).isEqualTo("PHASE_PRECEDENCE_UNMET");
        assertThat(list.at("/0/unmetPredecessorPhases")).isEqualTo(stage.path("unmetPredecessorPhases"));
        assertThat(send(get("/api/tasks?goalIds=" + goalId + "&schedulable=true"), 200).at("/data/items")).isEmpty();
        JsonNode goalCard = send(get("/api/goals?q=阶段依赖传递&includeDependencyBlockers=true"), 200)
            .at("/data/items/0/dependencyBlockers/0");
        assertThat(goalCard.at("/task/id").asString()).isEqualTo(downstream);
        assertThat(goalCard.path("unmetPredecessorPhases")).isEqualTo(stage.path("unmetPredecessorPhases"));

        send(write(post(goalPath + "/route-changes"), """
            {"edits":[{"kind":"CANCEL_PHASE","cancelPhase":{"phaseId":"%s"}}]}
            """.formatted(middle)), 200);
        assertThat(send(get(goalPath), 200).at("/data/phases/2/unmetPredecessorPhases"))
            .isEqualTo(stage.path("unmetPredecessorPhases"));
        send(write(post(goalPath + "/phase-switches"), """
            {"startPhaseIds":["%s"]}
            """.formatted(last)), 409);

        String upstreamTask = createTask("上游工作", "\"phaseId\":\"%s\"".formatted(first));
        assertThat(send(get("/api/tasks/" + upstreamTask), 200).at("/data/schedulability/result").asString())
            .isEqualTo("SCHEDULABLE");
        assertPartialPhaseLock(goalPath, downstream, stage.path("unmetPredecessorPhases"));
        send(post("/api/tasks/" + upstreamTask + "/complete"), 200);
        assertThat(send(get("/api/tasks/" + downstream), 200).at("/data/schedulability/result").asString())
            .isEqualTo("SCHEDULABLE");
        createTask("重新锁定", "\"phaseId\":\"%s\"".formatted(first));
        assertThat(send(get("/api/tasks/" + downstream), 200).at("/data/schedulability/result").asString())
            .isEqualTo("NOT_SCHEDULABLE");
        send(write(post(goalPath + "/route-changes"), """
            {"edits":[{"kind":"CANCEL_PHASE","cancelPhase":{"phaseId":"%s"}}]}
            """.formatted(first)), 200);
        assertThat(send(get("/api/tasks/" + downstream), 200).at("/data/schedulability/result").asString())
            .isEqualTo("SCHEDULABLE");
        assertThat(send(get(goalPath), 200).at("/data/phases/2/unmetPredecessorPhases")).isEmpty();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM task_dependency WHERE task_id = ?", Long.class, downstream))
            .isZero();
    }

    private void assertPartialPhaseLock(String goalPath, String downstream, JsonNode blockers) throws Exception {
        JsonNode mixedGoal = send(get(goalPath), 200).at("/data/goal");
        assertThat(mixedGoal.path("dependencyLocked").asBoolean()).isFalse();
        assertThat(mixedGoal.at("/dependencyBlockers/0/task/id").asString()).isEqualTo(downstream);
        assertThat(mixedGoal.at("/dependencyBlockers/0/unmetPredecessorPhases"))
            .isEqualTo(blockers);
        assertThat(send(get("/api/goals?q=阶段依赖传递&includeDependencyBlockers=true"), 200)
            .at("/data/items/0/dependencyBlockers")).isEmpty();
    }

    @Test
    void goalPrecedenceExposesTransitiveBlockersAndReleasesDownstreamWhenSatisfied() throws Exception {
        JsonNode upstream = createGoal("目标上游");
        String first = upstream.at("/goal/goalId").asString();
        String firstPhase = upstream.at("/phases/0/phaseId").asString();
        String middle = send(write(post("/api/goals"), """
            {"name":"目标中间","nature":"ONGOING","predecessorGoalIds":["%s"]}
            """.formatted(first)), 201).at("/data/goal/goal/goalId").asString();
        JsonNode downstream = createGoal("传递下游");
        String last = downstream.at("/goal/goalId").asString();
        String lastPhase = downstream.at("/phases/0/phaseId").asString();
        String lastPath = "/api/goals/" + last;
        send(post(lastPath + "/pause"), 200);
        JsonNode paused = send(write(patch(lastPath), goalPredecessors(middle)), 200).at("/data/goal");
        assertThat(paused.path("status").asString()).isEqualTo("PAUSED");
        assertThat(paused.path("dependencyLocked").asBoolean()).isTrue();
        assertThat(paused.at("/predecessorGoalIds/0").asString()).isEqualTo(middle);

        send(post(lastPath + "/resume"), 200);
        JsonNode goalCard = send(get("/api/goals?q=传递下游"), 200).at("/data/items/0");
        assertThat(goalCard.path("dependencyLocked").asBoolean()).isTrue();
        assertThat(goalCard.at("/tasks/total").asLong()).isZero();
        assertThat(goalCard.path("unmetPredecessorGoals").valueStream().map(row -> row.path("id").asString()).toList())
            .containsExactly(first, middle);
        send(post("/api/goals/" + middle + "/cancel"), 200);
        send(post("/api/goals/" + first + "/pause"), 200);
        String taskId = createTask("目标被锁的任务", "\"phaseId\":\"%s\"".formatted(lastPhase));
        JsonNode lastDetail = send(get(lastPath), 200).path("data");
        JsonNode blockers = lastDetail.at("/goal/unmetPredecessorGoals");
        assertThat(blockers).hasSize(1);
        assertThat(blockers.at("/0/id").asString()).isEqualTo(first);
        assertThat(blockers.at("/0/name").asString()).isEqualTo("目标上游");
        assertThat(blockers.at("/0/type").asString()).isEqualTo("GOAL");
        assertThat(lastDetail.at("/phases/0/unmetPredecessorGoals")).isEqualTo(blockers);
        assertThat(lastDetail.at("/goal/dependencyBlockers/0/unmetPredecessorGoals")).isEqualTo(blockers);
        assertThat(send(get("/api/goals/" + middle), 200).at("/data/goal/successorGoalIds/0").asString())
            .isEqualTo(last);
        JsonNode task = send(get("/api/tasks/" + taskId), 200).path("data");
        assertThat(task.at("/schedulability/reasons/0").asString()).isEqualTo("GOAL_PRECEDENCE_UNMET");
        assertThat(task.path("unmetPredecessorGoals")).isEqualTo(blockers);
        assertThat(send(get("/api/tasks?goalIds=" + last), 200).at("/data/items/0/unmetPredecessorGoals"))
            .isEqualTo(blockers);
        assertThat(send(get("/api/tasks?goalIds=" + last + "&schedulable=true"), 200).at("/data/items")).isEmpty();

        send(post("/api/goals/" + first + "/resume"), 200);
        String upstreamTask = createTask("交付前置目标", "\"phaseId\":\"%s\"".formatted(firstPhase));
        send(post("/api/tasks/" + upstreamTask + "/complete"), 200);
        assertThat(send(get("/api/tasks/" + taskId), 200).at("/data/schedulability/result").asString())
            .isEqualTo("SCHEDULABLE");
        send(post("/api/tasks/" + upstreamTask + "/undo-completion"), 200);
        assertThat(send(get(lastPath), 200).at("/data/goal/unmetPredecessorGoals")).isEqualTo(blockers);
        send(post("/api/goals/" + first + "/cancel"), 200);
        assertThat(send(get(lastPath), 200).at("/data/goal/unmetPredecessorGoals")).isEmpty();
        assertThat(db.queryForObject("SELECT count(*) FROM task_dependency WHERE task_id = ?", Long.class, taskId))
            .isZero();
        send(delete("/api/goals/" + middle), 200);
        assertThat(send(get(lastPath), 200).at("/data/goal/predecessorGoalIds")).isEmpty();
        assertThat(send(get("/api/goals/" + first), 200).at("/data/goal/successorGoalIds")).isEmpty();
    }

    @Test
    void goalPrecedencePatchValidatesCycleCompletionAndArchivedEndpoints() throws Exception {
        String first = createGoal("图校验上游").at("/goal/goalId").asString();
        JsonNode downstream = createGoal("图校验下游");
        String last = downstream.at("/goal/goalId").asString();
        String firstPath = "/api/goals/" + first;
        String lastPath = "/api/goals/" + last;
        send(write(patch(lastPath), goalPredecessors(first)), 200);
        assertThat(send(write(patch(firstPath), goalPredecessors(last)), 422)
            .at("/graphViolation/relation").asString()).isEqualTo("GOAL_PRECEDENCE");
        assertThat(send(write(patch(lastPath), "{\"name\":\"图校验改名\"}"), 200)
            .at("/data/goal/predecessorGoalIds/0").asString()).isEqualTo(first);
        send(write(patch(lastPath), "{\"predecessorGoalIds\":null}"), 400);
        assertThat(send(write(patch(lastPath), "{\"predecessorGoalIds\":[]}"), 200)
            .at("/data/goal/predecessorGoalIds")).isEmpty();

        String taskId = createTask("完成下游目标",
            "\"phaseId\":\"%s\"".formatted(downstream.at("/phases/0/phaseId").asString()));
        send(post("/api/tasks/" + taskId + "/complete"), 200);
        assertThat(send(write(patch(lastPath), goalPredecessors(first)), 422).path("code").asString())
            .isEqualTo("REFERENCE_INVALID");
        send(post(firstPath + "/cancel"), 200);
        assertThat(send(write(patch(lastPath), goalPredecessors(first)), 200)
            .at("/data/goal/unmetPredecessorGoals")).isEmpty();
        send(post(firstPath + "/archive"), 200);
        send(write(patch(lastPath), goalPredecessors(first)), 200);
        send(write(patch(lastPath), "{\"predecessorGoalIds\":[]}"), 409);
        send(post(lastPath + "/archive"), 200);
        send(write(patch(lastPath), "{\"predecessorGoalIds\":[]}"), 409);
        assertThat(send(get(lastPath), 200).at("/data/goal/predecessorGoalIds/0").asString()).isEqualTo(first);
    }

    private static String goalPredecessors(String goalId) {
        return "{\"predecessorGoalIds\":[\"%s\"]}".formatted(goalId);
    }

    @Test
    void addingUnmetPhasePrecedenceLocksInProgressButRejectsCompletedPhase() throws Exception {
        JsonNode goal = send(write(post("/api/goals"), """
            {"name":"补充前置阶段","phases":[
              {"clientRef":"a","name":"前置阶段"},
              {"clientRef":"b","name":"进行中阶段"},
              {"clientRef":"c","name":"已完成阶段"}
            ]}
            """), 201).at("/data/goal");
        String goalId = goal.at("/goal/goalId").asString();
        String first = goal.at("/phases/0/phaseId").asString();
        String started = goal.at("/phases/1/phaseId").asString();
        String completed = goal.at("/phases/2/phaseId").asString();
        String activeTask = createTask("进行中阶段任务", "\"phaseId\":\"%s\"".formatted(started));
        String completedTask = createTask("已完成阶段任务", "\"phaseId\":\"%s\"".formatted(completed));
        send(write(post("/api/goals/" + goalId + "/phase-switches"), """
            {"startPhaseIds":["%s"]}
            """.formatted(started)), 200);
        send(post("/api/tasks/" + completedTask + "/complete"), 200);

        String newPredecessors = """
            {"predecessorPhaseIds":["%s"]}
            """.formatted(first);
        JsonNode updated = send(write(patch("/api/phases/" + started), newPredecessors), 200).path("data");
        assertThat(updated.path("status").asString()).isEqualTo("IN_PROGRESS");
        assertThat(updated.at("/unmetPredecessorPhases/0/id").asString()).isEqualTo(first);
        assertThat(send(get("/api/tasks/" + activeTask), 200).at("/data/schedulability/result").asString())
            .isEqualTo("NOT_SCHEDULABLE");
        assertThat(send(write(patch("/api/phases/" + completed), newPredecessors), 422).path("code").asString())
            .isEqualTo("REFERENCE_INVALID");
        assertThat(send(get("/api/goals/" + goalId), 200).at("/data/phases/2/predecessorPhaseIds")).isEmpty();
    }

    @Test
    void routeChangeRollsBackNewPhaseWhenAddingItsTaskFails() throws Exception {
        String goal = createGoal("路线回滚").at("/goal/goalId").asString();
        String path = "/api/goals/" + goal;
        String edits = """
            {"edits":[
              {"kind":"ADD_PHASE","addPhase":{"clientRef":"next","name":"新阶段"}},
              {"kind":"ADD_TASK","addTask":{"clientRef":"task","name":"新任务","phase":{"clientRef":"next"}}}
            ]}
            """;
        db.execute("""
            CREATE TRIGGER reject_route_task BEFORE INSERT ON task
            WHEN NEW.name = '新任务'
            BEGIN SELECT RAISE(ABORT, 'TEST_TASK_INVALID'); END
            """);
        try {
            assertThat(send(write(post(path + "/route-changes"), edits), 500).path("code").asString())
                .isEqualTo("INTERNAL_ERROR");
            assertThat(send(get(path), 200).at("/data/phases")).hasSize(1);
            assertThat(count("SELECT COUNT(*) FROM task WHERE name='新任务'")).isZero();
        } finally {
            db.execute("DROP TRIGGER reject_route_task");
        }
        assertThat(send(write(post(path + "/route-changes"), edits), 200).at("/data/phases/1/name").asString())
            .isEqualTo("新阶段");
        assertThat(count("SELECT COUNT(*) FROM task WHERE name='新任务'")).isEqualTo(1);
    }

    @Test
    void deletingTaskUpdatesFourFallbacksAndRollsBackTogetherWithDecisionCleanup() throws Exception {
        JsonNode goal = createGoal("删除目标");
        String goalId = goal.path("goal").path("goalId").asString();
        String phase = goal.path("phases").path(0).path("phaseId").asString();
        String task = createTask("待删任务", "\"phaseId\":\"" + phase + "\"");
        assertThat(send(delete("/api/phases/" + phase), 409).path("code").asString()).isEqualTo("DELETION_BLOCKED");
        assertThat(send(delete("/api/goals/" + goalId), 409).path("code").asString()).isEqualTo("DELETION_BLOCKED");

        String decision = send(write(post("/api/decisions"),
            """
                {"question":"引用任务","status":"PENDING","links":[{"targetType":"TASK","targetId":"%s"},
                {"targetType":"PHASE","targetId":"%s"},{"targetType":"GOAL","targetId":"%s"}]}
                """.formatted(task, phase, goalId)), 201).path("data").path("decisionId").asString();
        String collectionOwner = createTask("集合任务", null);
        String collection = send(write(post("/api/item-collections"),
            "{\"name\":\"共享集合\",\"taskId\":\"" + collectionOwner + "\"}"), 201).path("data")
            .path("collectionId").asString();
        String items = "/api/item-collections/" + collection + "/items";
        String item = send(write(post(items), "{\"title\":\"一条资料\"}"), 201).path("data").path("itemId").asString();
        String history = items + "/" + item + "/processing-records";
        LocalDate today = days.today();
        send(write(post(history),
            "{\"taskId\":\"" + task + "\",\"businessDate\":\"" + today + "\"}"), 201);
        transaction.executeWithoutResult(status -> days.fix(today));
        seedHistoricalFacts(task, today.toString());
        JsonNode details = send(get("/api/tasks/" + task), 200).path("data");
        assertThat(details.path("recentExecutionDays").size()).isEqualTo(1);
        assertThat(details.path("review").path("sequences").size()).isEqualTo(1);

        db.execute("""
            CREATE TRIGGER reject_t12_delete BEFORE DELETE ON task
            WHEN OLD.name = '待删任务' BEGIN SELECT RAISE(ABORT, 'T12 rollback'); END
            """);
        try {
            send(delete("/api/tasks/" + task), 500);
            assertThat(count("SELECT COUNT(*) FROM plan_item WHERE id = 91 AND task_name IS NULL")).isEqualTo(1);
            assertThat(
                db.queryForObject("SELECT count(*) FROM decision_link WHERE decision_id = ?", Long.class, decision))
                .isEqualTo(3);
        } finally {
            db.execute("DROP TRIGGER reject_t12_delete");
        }

        send(delete("/api/tasks/" + task), 200);
        send(get("/api/tasks/" + task), 404);
        for (String table : HISTORICAL_TASK_SOURCES) {
            assertThat(count("SELECT COUNT(*) FROM " + table + " WHERE task_id IS NULL AND task_name = '待删任务'"))
                .describedAs(table).isEqualTo(1);
        }
        assertThat(send(get(history), 200).path("data").path("items").path(0).path("taskName").asString())
            .isEqualTo("待删任务");
        db.update("INSERT INTO rule (id, body, created_at, updated_at) VALUES (94, '目标范围', 0, 0)");
        db.update("INSERT INTO rule_goal (rule_id, goal_id) VALUES (94, ?)", goalId);
        send(delete("/api/goals/" + goalId), 200);
        assertThat(db.queryForObject("SELECT disabled_reason FROM rule WHERE id = 94", String.class))
            .isEqualTo("GOAL_SCOPE_EMPTIED");
        assertThat(db.queryForObject("SELECT count(*) FROM decision_link WHERE decision_id = ?", Long.class, decision))
            .isZero();
        assertThat(count("SELECT COUNT(*) FROM pragma_foreign_key_check")).isZero();
    }

    private void seedHistoricalFacts(String taskId, String date) {
        db.update("""
            INSERT INTO review_sequence (id, task_id, base_business_date, interval_days, created_at, updated_at)
            VALUES (91, ?, ?, '[1,3,7,14,30]', 0, 0)
            """, taskId, date);
        db.update("""
            INSERT INTO plan_item (id, business_date, kind, task_id, activity_tag_id, start_at, end_at, status,
              created_at, updated_at)
            SELECT 91, business_date, 'TASK', ?, (SELECT min(id) FROM activity_tag),
              start_at + 1000, start_at + 3000, 'COMPLETED', 0, 0
            FROM business_day WHERE business_date = ?
            """, taskId, date);
        db.update("""
            INSERT INTO unplanned_activity (id, business_date, task_id, name, activity_tag_id, created_at, updated_at)
            SELECT 91, ?, ?, '真实活动', id, 0, 0 FROM activity_tag ORDER BY id LIMIT 1
            """, date, taskId);
        db.update("""
            INSERT INTO execution_segment (id, business_date, unplanned_activity_id, started_at, ended_at,
              created_at, updated_at)
            SELECT 91, business_date, 91, start_at + 1000, start_at + 2000, 0, 0
            FROM business_day WHERE business_date = ?
            """, date);
    }

    private String createTask(String name, String fields) throws Exception {
        String body = "{\"name\":\"" + name + "\"" + (fields == null ? "" : "," + fields) + "}";
        return send(write(post("/api/tasks"), body), 201).path("data").path("taskId").asString();
    }

    private JsonNode task(String id) throws Exception {
        return send(get("/api/tasks/" + id), 200).path("data").path("task");
    }

    private JsonNode createGoal(String name) throws Exception {
        return send(write(post("/api/goals"), """
            {"name":"%s","phases":[{"clientRef":"a","name":"首个阶段","expectedDate":"2026-12-01"}]}
            """.formatted(name)), 201).path("data").path("goal");
    }

    private long count(String sql) {
        return db.queryForObject(sql, Long.class);
    }

    private static MockHttpServletRequestBuilder write(MockHttpServletRequestBuilder request, String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private JsonNode send(MockHttpServletRequestBuilder request, int status) throws Exception {
        MockHttpServletResponse response =
            mvc.perform(request.header("Host", "localhost").header("X-Planloom-Request", "1")
                .header("Origin", "http://localhost").with(servlet -> {
                    servlet.setServletPath(servlet.getRequestURI());
                    return servlet;
                })).andReturn().getResponse();
        String body = response.getContentAsString();
        assertThat(response.getStatus()).as(body).isEqualTo(status);
        return json.readTree(body);
    }
}
