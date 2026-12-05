package com.planloom.common.model.dto;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

public final class BaseVersionDeserializer extends ValueDeserializer<Long> {
    @Override
    public Long deserialize(JsonParser parser, DeserializationContext context) {
        if (!parser.hasToken(JsonToken.VALUE_NUMBER_FLOAT)) {
            return context.readValue(parser, Long.class);
        }
        try {
            return parser.getDecimalValue().longValueExact();
        } catch (ArithmeticException ignored) {
            return context.reportInputMismatch(Long.class, "版本号必须是 int64 整数");
        }
    }
}
