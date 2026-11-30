package com.planloom.common.model.dto;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * 读取版本号，禁止将有小数部分的 JSON 数值截断为整数。
 *
 * @author silas
 * @since 2026-11-29
 */
public final class BaseVersionDeserializer extends ValueDeserializer<Long> {
    @Override
    public Long deserialize(JsonParser parser, DeserializationContext context) {
        if (!parser.hasToken(JsonToken.VALUE_NUMBER_FLOAT)) {
            return context.readValue(parser, Long.class);
        }
        try {
            // JSON Schema 允许以 0.0 等形式表示整数，但转换不能丢失精度。
            return parser.getDecimalValue().longValueExact();
        } catch (ArithmeticException ignored) {
            return context.reportInputMismatch(Long.class, "版本号必须是 int64 整数");
        }
    }
}
