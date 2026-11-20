package com.planloom.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.function.Supplier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 配置业务时钟并在请求开始时采样，隔离测试可使用文件控制时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration(proxyBeanMethods = false)
public class BusinessClockConfig {
    /** 存放单次请求采样时刻的请求属性名。 */
    private static final String SAMPLE = BusinessClockConfig.class.getName() + ".sample";

    @Bean
    Clock businessClock(LocalEnvironment local, Environment environment, ObjectMapper json) {
        Path clockFile = local.home().resolve("test-clock.json");
        boolean isolatedTest = local.isolated() && environment.acceptsProfiles(Profiles.of("test"));
        if (!isolatedTest && Files.exists(clockFile)) {
            throw new IllegalStateException("test-clock.json requires the isolated test profile");
        }
        Clock system = Clock.systemUTC();
        Supplier<Instant> source = isolatedTest ? new FileClock(clockFile, json, system) : system::instant;
        return new RequestClock(source, ZoneOffset.UTC);
    }

    @Bean
    WebMvcConfigurer sampleBusinessTime(Clock clock) {
        return new WebMvcConfigurer() {
            @Override
            public void addInterceptors(InterceptorRegistry registry) {
                registry.addInterceptor(new HandlerInterceptor() {
                    @Override
                    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                        clock.instant();
                        return true;
                    }
                }).addPathPatterns("/api/**").excludePathPatterns("/api/health");
            }
        };
    }

    /**
     * 请求内复用首次采样的时刻，请求外直接读取时钟来源。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static final class RequestClock extends Clock {
        private final Supplier<Instant> source;
        private final ZoneId zone;

        private RequestClock(Supplier<Instant> source, ZoneId zone) {
            this.source = source;
            this.zone = zone;
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return new RequestClock(source, zone);
        }

        @Override
        public Instant instant() {
            if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
                HttpServletRequest request = attributes.getRequest();
                if (request.getAttribute(SAMPLE) instanceof Instant instant) {
                    return instant;
                }
                Instant instant = source.get();
                request.setAttribute(SAMPLE, instant);
                return instant;
            }
            return source.get();
        }
    }

    /**
     * 从隔离测试文件读取固定或继续走时的时钟配置，并阻止时钟回退。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static final class FileClock implements Supplier<Instant> {
        /** 测试时钟控制文件中声明走时模式的字段。 */
        private static final String MODE = "mode";
        private final Path path;
        private final ObjectMapper json;
        private final Clock system;
        private JsonNode configuration;
        private Instant anchor;
        private long anchorTick;
        private boolean running;

        private FileClock(Path path, ObjectMapper json, Clock system) {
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
}
