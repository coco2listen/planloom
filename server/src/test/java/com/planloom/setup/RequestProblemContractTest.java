package com.planloom.setup;

import com.planloom.IsolatedWorkspace;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc
class RequestProblemContractTest {
    @TempDir
    static Path home;

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) {
        IsolatedWorkspace.configure(properties, home);
    }

    @Test
    void preservesMvcMethodAndMediaTypeErrorsAfterSecurityChecks() throws Exception {
        send(post("/api/health"))
            .andExpect(status().isMethodNotAllowed())
            .andExpect(header().string("Allow", "GET"))
            .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
        send(put("/api/settings/business-day").contentType(MediaType.TEXT_PLAIN).content("invalid"))
            .andExpect(status().isUnsupportedMediaType())
            .andExpect(header().string("Accept", "application/json"))
            .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"no", "1.5", "2147483648", "0", "31"})
    void namesExecutionHistoryLimitForInvalidTypeAndRange(String limit) throws Exception {
        assertInvalidField(get("/api/tasks/1/execution-history").param("limit", limit), "limit");
    }

    @Test
    void decisionListNamesTheMissingTargetParameter() throws Exception {
        assertInvalidField(get("/api/decisions").param("targetType", "PHASE"), "targetId");
        assertInvalidField(get("/api/decisions").param("targetId", "1"), "targetType");
    }

    private void assertInvalidField(MockHttpServletRequestBuilder request, String field) throws Exception {
        send(request).andExpect(status().isBadRequest())
            .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.fieldErrors[0].field").value(field));
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request.header("Host", "localhost").header("X-Planloom-Request", "1"));
    }
}
