package com.planloom.schedule.model.enums;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/**
 * 可为活动标签选择的颜色。
 *
 * @author silas
 * @since 2026-11-20
 */
public enum ColorKey {
    /**
     * 学习配色。
     */
    STUDY("study"),
    /**
     * 复习配色。
     */
    REVIEW("review"),
    /**
     * 实践配色。
     */
    PRACTICE("practice"),
    /**
     * 工作配色。
     */
    WORK("work"),
    /**
     * 规划配色。
     */
    PLANNING("planning"),
    /**
     * 用餐配色。
     */
    MEAL("meal"),
    /**
     * 运动配色。
     */
    EXERCISE("exercise"),
    /**
     * 睡眠配色。
     */
    SLEEP("sleep"),
    /**
     * 休息配色。
     */
    REST("rest"),
    /**
     * 自由活动配色。
     */
    FREE("free");

    private final String wireValue;

    ColorKey(String wireValue) {
        this.wireValue = wireValue;
    }

    @JsonValue
    public String wireValue() {
        return wireValue;
    }

    @JsonCreator
    public static ColorKey fromValue(String wireValue) {
        for (ColorKey color : values()) {
            if (color.wireValue.equals(wireValue)) {
                return color;
            }
        }
        throw new IllegalArgumentException("Unexpected value '" + wireValue + "'");
    }
}
