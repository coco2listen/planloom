package com.planloom.rule;

import com.planloom.IsolatedWorkspace;
import com.planloom.config.FileClockTestConfig;
import com.planloom.settings.service.BusinessDayService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(FileClockTestConfig.class)
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class RuleContractTest {
    private static final String RULES = "/api/rules";
    private static final String GOALS = "/api/goals";

    @TempDir
    static Path root;
    @LocalServerPort
    int port;
    @Autowired
    JsonMapper json;
    @Autowired
    JdbcTemplate db;
    @Autowired
    BusinessDayService days;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws Exception {
        Path home = Files.createDirectory(root.resolve("app"));
        setClock("2026-11-19T22:00:00Z");
        IsolatedWorkspace.configure(properties, home);
    }

    @Test
    void currentBusinessDayDeterminesExpiryWhilePlanningUsesTheRequestedDateAndScope() throws Exception {
        LocalDate today = days.today();
        String goal = createGoal("范围目标");
        String otherGoal = createGoal("范围之外");
        String scoped = createRule("目标规则", json.writeValueAsString(List.of(goal)), null, null);
        String global = createRule("全局规则", "[]", null, null);
        String temporary = createRule("当日规则", json.writeValueAsString(List.of(goal)), today, today);
        String nextDay = createRule("次日规则", "[]", today.plusDays(1), today.plusDays(1));
        String disabled = createRule("主动停用", "[]", null, null);
        send(HttpMethod.POST, RULES + "/" + disabled + "/disable", null, 200);

        JsonNode todayForGoal = planning(today, goal);
        assertThat(ids(todayForGoal)).contains(scoped, global, temporary).doesNotContain(nextDay, disabled);
        assertThat(todayForGoal.path("statusCounts").path("expired").asInt()).isZero();
        assertThat(rule(todayForGoal, temporary).path("displayStatus").asString()).isEqualTo("ACTIVE");
        assertThat(ids(planning(today, otherGoal))).contains(global).doesNotContain(scoped, temporary);
        assertThat(ids(planning(today.plusDays(1), goal))).contains(scoped, global, nextDay).doesNotContain(temporary);
        assertThat(ids(planning(today, null))).contains(scoped, global, temporary);
        send(HttpMethod.GET, RULES + "?date=" + today + "&includeDisabled=false", null, 400);
        send(HttpMethod.GET, RULES + "?goalIds=" + goal, null, 400);

        setClock("2026-11-20T22:00:00Z");
        JsonNode list = send(HttpMethod.GET, RULES, null, 200).path("data");
        JsonNode expired = rule(list, temporary);
        assertThat(expired.path("status").asString()).isEqualTo("ACTIVE");
        assertThat(expired.path("displayStatus").asString()).isEqualTo("EXPIRED");
        assertThat(list.path("statusCounts").path("expired").asInt()).isEqualTo(1);
        assertThat(ids(planning(today, goal))).contains(temporary);
        assertThat(ids(list)).doesNotContain(disabled);
        assertThat(ids(allRules())).contains(disabled);

        JsonNode updated = send(HttpMethod.PATCH, RULES + "/" + temporary, "{\"body\":\"修订正文\"}", 200).path("data");
        assertThat(updated.path("body").asString()).isEqualTo("修订正文");
        send(HttpMethod.PUT, RULES + "/" + temporary + "/scope",
            "{\"goalIds\":[\"%s\"],\"dateFrom\":null,\"dateTo\":null}".formatted(otherGoal), 200);
        JsonNode extended = rule(allRules(), temporary);
        assertThat(extended.path("displayStatus").asString()).isEqualTo("ACTIVE");
        assertThat(extended.path("scope").path("kind").asString()).isEqualTo("LONG_TERM");
        assertThat(ids(planning(days.today(), goal))).doesNotContain(temporary);
        assertThat(ids(planning(days.today(), otherGoal))).contains(temporary);
    }

    @Test
    void deletingGoalsCascadesLinksAndRequiresReselectionOnlyWhenTheScopeEmpties() throws Exception {
        String first = createGoal("第一个范围目标");
        String last = createGoal("最后一个范围目标");
        String replacement = createGoal("替换范围目标");
        String scoped = createRule("目标删除规则", json.writeValueAsString(List.of(first, last)), null, null);
        String global = createRule("删除测试全局规则", "[]", null, null);
        String disabled = createRule("目标删除以前停用", json.writeValueAsString(List.of(last)), null, null);
        send(HttpMethod.POST, RULES + "/" + disabled + "/disable", null, 200);

        send(HttpMethod.DELETE, GOALS + "/" + first, null, 200);
        JsonNode retained = rule(allRules(), scoped);
        assertThat(retained.path("status").asString()).isEqualTo("ACTIVE");
        assertThat(retained.path("scope").path("kind").asString()).isEqualTo("LONG_TERM");
        assertThat(retained.path("scope").path("goals").valueStream()
            .map(goal -> goal.path("goal").path("id").asString()).toList()).containsExactly(last);
        assertThat(ids(planning(days.today(), replacement))).contains(global).doesNotContain(scoped);

        db.execute("""
            CREATE TRIGGER reject_rule_goal_delete BEFORE DELETE ON goal
            WHEN OLD.name = '最后一个范围目标' BEGIN SELECT RAISE(ABORT, 'rule scope rollback'); END
            """);
        try {
            send(HttpMethod.DELETE, GOALS + "/" + last, null, 500);
            assertThat(rule(allRules(), scoped).path("status").asString()).isEqualTo("ACTIVE");
            assertThat(ids(planning(days.today(), last))).contains(scoped);
        } finally {
            db.execute("DROP TRIGGER reject_rule_goal_delete");
        }

        send(HttpMethod.DELETE, GOALS + "/" + last, null, 200);
        JsonNode list = allRules();
        for (String ruleId : List.of(scoped, disabled)) {
            JsonNode emptied = rule(list, ruleId);
            assertThat(emptied.path("status").asString()).isEqualTo("DISABLED");
            assertThat(emptied.path("disabledReason").asString()).isEqualTo("GOAL_SCOPE_EMPTIED");
            assertThat(emptied.path("scope").path("kind").asString()).isEqualTo("GOAL_SCOPE_EMPTIED");
            assertThat(emptied.path("scope").path("goals").isEmpty()).isTrue();
        }
        assertThat(ids(planning(days.today(), null))).contains(global).doesNotContain(scoped, disabled);

        String enablePath = RULES + "/" + scoped + "/enable";
        assertThat(send(HttpMethod.POST, enablePath, "{}", 422).path("code").asString())
            .isEqualTo("RULE_SCOPE_INVALID");
        send(HttpMethod.POST, enablePath, "{\"goalIds\":[\"%s\"]}".formatted(replacement), 200);
        assertThat(ids(planning(days.today(), replacement))).contains(scoped, global);
        assertThat(ids(planning(days.today(), "0"))).contains(global).doesNotContain(scoped);
    }

    private static void setClock(String instant) throws Exception {
        Files.writeString(root.resolve("app/test-clock.json"),
            "{\"mode\":\"FIXED\",\"instant\":\"%s\"}".formatted(instant));
    }

    private String createGoal(String name) throws Exception {
        return send(HttpMethod.POST, GOALS,
            "{\"name\":\"%s\",\"phases\":[{\"clientRef\":\"a\",\"name\":\"首个阶段\"}]}".formatted(name), 201)
            .path("data").path("goal").path("goal").path("goalId").asString();
    }

    private String createRule(String body, String goalIds, LocalDate from, LocalDate to) throws Exception {
        return send(HttpMethod.POST, RULES,
            """
                {"body":%s,"goalIds":%s,"dateFrom":%s,"dateTo":%s}
                """.formatted(json.writeValueAsString(body), goalIds, json.writeValueAsString(from),
                json.writeValueAsString(to)),
            201).path("data").path("rule").path("ruleId").asString();
    }

    private JsonNode planning(LocalDate date, String goal) throws Exception {
        String query = "?date=" + date + (goal == null ? "" : "&goalIds=" + goal);
        return send(HttpMethod.GET, RULES + query, null, 200).path("data");
    }

    private JsonNode allRules() throws Exception {
        return send(HttpMethod.GET, RULES + "?includeDisabled=true", null, 200).path("data");
    }

    private static List<String> ids(JsonNode list) {
        return list.path("items").valueStream().map(rule -> rule.path("ruleId").asString()).toList();
    }

    private static JsonNode rule(JsonNode list, String id) {
        return list.path("items").valueStream().filter(rule -> id.equals(rule.path("ruleId").asString()))
            .findFirst().orElseThrow();
    }

    private JsonNode send(HttpMethod method, String path, String body, int status) throws Exception {
        RestClient.RequestBodySpec request = RestClient.create("http://127.0.0.1:" + port)
            .method(method).uri(path).header("X-Planloom-Request", "1");
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).body(body);
        }
        return request.exchange((sent, response) -> {
            String content = response.bodyTo(String.class);
            assertThat(response.getStatusCode().value()).as(content).isEqualTo(status);
            return json.readTree(content);
        });
    }
}
