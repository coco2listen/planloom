package com.planloom.goal.model.vo;

/**
 * 请求内临时标识与正式对象的对应关系。
 *
 * @author silas
 * @since 2026-11-20
 */
public record IdMappingVO(String clientRef, Type type, String id) {
    /**
     * 正式标识所指向的对象类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    public enum Type {
        /** 阶段。 */
        PHASE,

        /** 里程碑。 */
        MILESTONE,

        /** 任务。 */
        TASK
    }
}
