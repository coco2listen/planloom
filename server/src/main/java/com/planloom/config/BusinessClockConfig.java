package com.planloom.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.function.Supplier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration(proxyBeanMethods = false)
public class BusinessClockConfig {
    private static final String SAMPLE = BusinessClockConfig.class.getName() + ".sample";

    @Bean
    Clock businessClock() {
        return new RequestClock(Clock.systemUTC()::instant, ZoneOffset.UTC);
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

    static final class RequestClock extends Clock {
        private final Supplier<Instant> source;
        private final ZoneId zone;

        RequestClock(Supplier<Instant> source, ZoneId zone) {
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

}
