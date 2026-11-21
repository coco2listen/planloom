package com.planloom.goal.model.vo;

/** 请求内临时标识与正式对象的对应关系。 */
public record IdMappingVO(String clientRef, Type type, String id) {
    public enum Type {
        PHASE, MILESTONE, TASK
    }
}
