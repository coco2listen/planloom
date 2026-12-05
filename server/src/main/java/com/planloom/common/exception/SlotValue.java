package com.planloom.common.exception;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

@JsonPropertyOrder({"activityTag", "anchoredEnd", "anchoredStart", "endLocal", "startLocal"})
public record SlotValue(
    String startLocal, String endLocal, boolean anchoredStart, boolean anchoredEnd, PreviewRefVO activityTag) {
}
