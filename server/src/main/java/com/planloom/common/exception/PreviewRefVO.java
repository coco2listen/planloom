package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;

@JsonPropertyOrder({"deleted", "id", "name", "type"})
public record PreviewRefVO(
    RefTargetType type,
    String id,
    @JsonInclude(JsonInclude.Include.ALWAYS) @JsonSetter(nulls = Nulls.SET) String name,
    boolean deleted) {
}
