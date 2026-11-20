package com.planloom.audit.mapper;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AuditMapper {
    record SavedRequest(String channel, String requestFingerprint, int httpStatus,
                        String resourceType, long resourceId, long operationId) {}

    record Change(String channel, String clientLabel, long occurredAt) {}

    @Insert("""
            INSERT INTO operation_record (id, channel, operation_type, occurred_at)
            VALUES (#{id}, #{channel}, #{operation}, #{now})
            """)
    void insertOperation(long id, String channel, String operation, long now);

    @Select("""
            SELECT channel, request_fingerprint, http_status, resource_type, resource_id, operation_id
            FROM idempotency_record WHERE idempotency_key = #{key}
            """)
    SavedRequest request(String key);

    @Insert("""
            INSERT INTO idempotency_record
                (idempotency_key, channel, request_fingerprint, http_status,
                 resource_type, resource_id, operation_id, created_at)
            VALUES (#{key}, #{channel}, #{fingerprint}, #{status}, #{resourceType},
                    #{resourceId}, #{operationId}, #{now})
            """)
    void insertRequest(String key, String channel, String fingerprint, int status, String resourceType,
                       long resourceId, long operationId, long now);

    @Insert("""
            INSERT INTO field_revision
                (id, operation_id, entity_type, entity_id, entity_version, field_name, old_value, new_value)
            VALUES (#{id}, #{operationId}, #{type}, #{entityId}, #{version}, #{field}, #{before}, #{after})
            """)
    void insertRevision(long id, long operationId, String type, long entityId, long version,
                        String field, String before, String after);

    @Select("""
            SELECT o.channel, o.client_label, o.occurred_at FROM field_revision r
            JOIN operation_record o ON o.id = r.operation_id
            WHERE r.entity_type = #{type} AND r.entity_id = #{id}
              AND r.field_name = #{field} AND r.entity_version > #{baseVersion}
            ORDER BY r.entity_version DESC, r.id DESC LIMIT 1
            """)
    Change source(String type, long id, String field, long baseVersion);

    @Select("SELECT channel, client_label, occurred_at FROM operation_record WHERE id = #{id}")
    Change operation(long id);
}
