package com.planloom.audit.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 联查字段修订与操作记录，为版本冲突提供最后一次变更来源。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface AuditMapper {
    /**
     * 从操作记录读取的渠道、客户端标签与发生时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Change(String channel, String clientLabel, long occurredAt) {}

    /**
     * 查找实体指定字段在基准版本之后的最近变更来源。
     *
     * @param type 实体类型
     * @param id 实体标识
     * @param field 业务字段名
     * @param baseVersion 客户端据以编辑的实体版本
     * @return 最近的变更来源，无后续修订时为 {@code null}
     */
    public Change source(@Param("type") String type, @Param("id") long id,
                  @Param("field") String field, @Param("baseVersion") long baseVersion);
}
