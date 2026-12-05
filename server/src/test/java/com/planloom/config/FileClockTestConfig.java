package com.planloom.config;

import java.nio.file.Path;
import java.time.Clock;
import java.time.ZoneOffset;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.json.JsonMapper;

@TestConfiguration(proxyBeanMethods = false)
public class FileClockTestConfig {
    @Bean
    @Primary
    Clock testBusinessClock(@Value("${PLANLOOM_HOME}") Path home, JsonMapper mapper) {
        return new BusinessClockConfig.RequestClock(
            new FileClock(home.resolve("test-clock.json"), mapper, Clock.systemUTC()), ZoneOffset.UTC);
    }
}
