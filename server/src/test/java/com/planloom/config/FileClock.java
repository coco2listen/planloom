package com.planloom.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.function.Supplier;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

final class FileClock implements Supplier<Instant> {
    private static final String MODE = "mode";
    private final Path path;
    private final ObjectMapper json;
    private final Clock system;
    private JsonNode configuration;
    private Instant anchor;
    private long anchorTick;
    private boolean running;

    FileClock(Path path, ObjectMapper json, Clock system) {
        this.path = path;
        this.json = json;
        this.system = system;
    }

    @Override
    public synchronized Instant get() {
        try {
            if (Files.notExists(path) && configuration == null) {
                return system.instant();
            }
            JsonNode next = json.readTree(Files.readString(path));
            long tick = System.nanoTime();
            if (next.equals(configuration)) {
                return effective(tick);
            }
            String mode = next.path(MODE).asString();
            String key = switch (mode) {
                case "FIXED" -> "instant";
                case "RUNNING" -> "from";
                default -> throw new IllegalArgumentException("Invalid test clock mode");
            };
            if (!next.isObject() || !next.propertyNames().equals(Set.of(MODE, key))
                || !next.path(key).isString()) {
                throw new IllegalArgumentException("Invalid test clock file");
            }
            Instant proposed = Instant.parse(next.path(key).asString());
            if (configuration != null && proposed.isBefore(effective(tick))) {
                throw new IllegalArgumentException("Test clock cannot move backwards");
            }
            configuration = next;
            anchor = proposed;
            anchorTick = tick;
            running = mode.equals("RUNNING");
            return anchor;
        } catch (IOException | RuntimeException failure) {
            throw new IllegalStateException("Cannot read business test clock", failure);
        }
    }

    private Instant effective(long tick) {
        return running ? anchor.plusNanos(tick - anchorTick) : anchor;
    }
}
