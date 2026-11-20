package com.planloom.audit.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface AuditMapper {
    record Change(String channel, String clientLabel, long occurredAt) {}

    Change source(@Param("type") String type, @Param("id") long id,
                  @Param("field") String field, @Param("baseVersion") long baseVersion);
}
