package com.planloom.audit.service;

import com.planloom.audit.model.enums.LastChange;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

public interface AuditService {
    public record Replay<T>(int status, T body) {}
    public record ReplayRecord(String resourceType, long resourceId, long operationId) {}

    public long operation(String operationId, boolean mcp, Instant now);

    public <T> Replay<T> replay(String key, String operationId, boolean mcp, Object request,
                                Object scope, Function<ReplayRecord, T> readBack);

    public void record(String key, String operationId, boolean mcp, Object request, Object scope,
                       int status, String resourceType, long resourceId, long recordId, Instant now);

    public void revision(long operationId, String entityType, long entityId, long version,
                         String field, Object before, Object after);

    public Optional<LastChange> source(String entityType, long id, String field, long baseVersion);

    public Map<Long, LastChange> sources(Set<Long> ids);

    public LastChange source(long operationId);

    public String previewBasis(String operationId, Object facts);
}
