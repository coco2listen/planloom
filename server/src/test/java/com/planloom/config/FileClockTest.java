package com.planloom.config;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FileClockTest {
    @Test
    void runningAnchorAdvancesAndRejectsMalformedOrBackwardChanges(@TempDir Path home) throws Exception {
        Path path = home.resolve("test-clock.json");
        Instant beforeBoundary = Instant.parse("2026-11-20T03:59:59Z");
        FileClock clock = new FileClock(path, JsonMapper.builder().build(),
            Clock.fixed(beforeBoundary.minusSeconds(10), ZoneOffset.UTC));
        assertThat(clock.get()).isEqualTo(beforeBoundary.minusSeconds(10));

        Files.writeString(path, """
            {"mode":"RUNNING","from":"2026-11-20T03:59:59Z"}
            """);
        assertThat(clock.get()).isEqualTo(beforeBoundary);
        assertThat(clock.get()).isAfter(beforeBoundary);

        Files.writeString(path, """
            {"mode":"FIXED","instant":"2026-11-20T03:59:58Z"}
            """);
        assertThatThrownBy(clock::get).hasRootCauseMessage("Test clock cannot move backwards");

        Files.writeString(path, "{invalid");
        assertThatThrownBy(clock::get).hasMessage("Cannot read business test clock");

        Instant fixed = Instant.parse("2026-11-20T08:00:00Z");
        Files.writeString(path, """
            {"mode":"FIXED","instant":"2026-11-20T08:00:00Z"}
            """);
        assertThat(clock.get()).isEqualTo(fixed);
        assertThat(clock.get()).isEqualTo(fixed);
    }
}
