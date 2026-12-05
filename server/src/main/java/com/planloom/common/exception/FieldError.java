package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

@JsonPropertyOrder({"field", "message"})
public record FieldError(String field, String message) {
}
