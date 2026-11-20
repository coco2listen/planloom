package com.planloom.config;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import org.openapitools.jackson.nullable.JsonNullable;
import org.openapitools.jackson.nullable.JsonNullableJackson3Module;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.cfg.ConstructorDetector;

/**
 * 配置请求 JSON 的严格反序列化，并保留 JsonNullable 的未传、null 与有值三态。
 *
 * @author silas
 * @since 2026-11-18
 */
@Configuration
public class JacksonConfig {
    @Bean
    JsonNullableJackson3Module jsonNullableModule() {
        return new JsonNullableJackson3Module();
    }

    @Bean
    JsonMapperBuilderCustomizer strictRequests() {
        return builder -> builder
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                // 生成的便捷构造器接收解包后的值。通过 setter 反序列化以保留 JsonNullable 三态。
                .constructorDetector(ConstructorDetector.DEFAULT.withRequireAnnotation(true))
                .changeDefaultNullHandling(nulls -> JsonSetter.Value.construct(Nulls.FAIL, Nulls.FAIL))
                .withConfigOverride(JsonNullable.class, override ->
                        override.setNullHandling(JsonSetter.Value.construct(Nulls.SET, Nulls.FAIL)));
    }
}
