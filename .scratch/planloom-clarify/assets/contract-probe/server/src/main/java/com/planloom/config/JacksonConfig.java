package com.planloom.config;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import org.openapitools.jackson.nullable.JsonNullable;
import org.openapitools.jackson.nullable.JsonNullableJackson3Module;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.DeserializationFeature;

@Configuration
public class JacksonConfig {

    @Bean
    JsonNullableJackson3Module jsonNullableModule() {
        return new JsonNullableJackson3Module();
    }

    /** 请求 DTO 的 additionalProperties: false 与「非可空字段不接受 null」由反序列化统一保证。 */
    @Bean
    JsonMapperBuilderCustomizer strictRequests() {
        return builder -> builder
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .changeDefaultNullHandling(n -> JsonSetter.Value.forValueNulls(Nulls.FAIL))
                // 契约可空字段生成为 JsonNullable：显式 null 表示清除，不能被上面的默认规则拒绝
                .withConfigOverride(JsonNullable.class, o -> o.setNullHandling(JsonSetter.Value.forValueNulls(Nulls.SET)));
    }
}
