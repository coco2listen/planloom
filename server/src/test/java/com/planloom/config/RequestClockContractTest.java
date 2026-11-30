package com.planloom.config;

import com.planloom.IsolatedWorkspace;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * 通过业务日期读取入口观察同一请求的采样次数和跨日结果。
 *
 * @author silas
 * @since 2026-11-29
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RequestClockContractTest {
    @TempDir
    static Path home;
    @Autowired
    MockMvc mvc;
    @Autowired
    JsonMapper json;
    @Autowired
    AtomicInteger samples;

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry properties) throws IOException {
        Files.writeString(home.resolve("config.json"), "{\"port\":18098}");
        properties.add("PLANLOOM_HOME", home::toString);
    }

    @Test
    void usesOneSourceSamplePerRequestAcrossBoundary() throws Exception {
        IsolatedWorkspace.setInitialBoundary(home.resolve("Planloom"), "UTC", "04:00");
        samples.set(0);
        String first = readDate() + " / 累计采样 " + samples.get();
        String second = readDate() + " / 累计采样 " + samples.get();
        assertThat(first + "\n" + second).isEqualTo("""
            2026-11-19 / 累计采样 1
            2026-11-20 / 累计采样 2""");
    }

    private String readDate() throws Exception {
        String path = "/api/settings/business-day";
        byte[] body = mvc.perform(get(path).servletPath(path).header("Host", "127.0.0.1:18098")
            .header("Origin", "http://127.0.0.1:18098")).andReturn().getResponse().getContentAsByteArray();
        JsonNode response = json.readTree(body);
        return response.at("/data/currentBusinessDay/businessDate").asString();
    }

    /**
     * 使用跨过日界的两个相邻源采样。
     *
     * @author silas
     * @since 2026-11-29
     */
    @TestConfiguration(proxyBeanMethods = false)
    static class ClockFixture {
        @Bean
        AtomicInteger samples() {
            return new AtomicInteger();
        }

        @Bean
        @Primary
        Clock crossingClock(AtomicInteger samples) {
            return new BusinessClockConfig.RequestClock(() -> Instant.parse(samples.getAndIncrement() == 0
                ? "2026-11-20T03:59:59Z" : "2026-11-20T04:00:00Z"), ZoneOffset.UTC);
        }
    }
}
