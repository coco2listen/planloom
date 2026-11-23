package com.planloom.setup.model.dto;

import jakarta.validation.constraints.NotNull;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * 兼容旧客户端完成首次引导时提交的 AI 集成跳过字段。
 *
 * @author silas
 * @since 2026-11-22
 */
public record CompleteWelcomeDTO(
    @NotNull @JsonDeserialize(using = CompleteWelcomeDTO.StrictBooleanDeserializer.class) Boolean aiSkipped) {

    /**
     * 只接受 JSON 布尔值，避免 Jackson 将字符串或数字转换为布尔值。
     *
     * @author silas
     * @since 2026-11-22
     */
    private static final class StrictBooleanDeserializer extends ValueDeserializer<Boolean> {
        @Override
        public Boolean deserialize(JsonParser parser, DeserializationContext context) {
            return parser.getBooleanValue();
        }
    }
}
