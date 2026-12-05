package com.planloom.goal.model.vo;

public record IdMappingVO(String clientRef, Type type, String id) {
    public enum Type {
        PHASE,

        TASK
    }
}
