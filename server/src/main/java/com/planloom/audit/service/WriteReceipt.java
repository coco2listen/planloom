package com.planloom.audit.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.audit.service.AuditService.ReplayRecord;
import java.time.Instant;
import java.util.function.Function;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;

/**
 * 将一次业务请求的操作、渠道、参数和范围固定为同一个幂等键依据。
 *
 * @author silas
 * @since 2026-12-01
 */
@RequiredArgsConstructor
public final class WriteReceipt {
    private final AuditService audit;
    private final String key;
    private final String operation;
    private final boolean mcp;
    private final Object request;
    private final Object scope;

    public <T> Replay<T> replay(Function<ReplayRecord, T> readBack) {
        return audit.replay(key, operation, mcp, request, scope, readBack);
    }

    public <T> Replay<T> write(Function<ReplayRecord, T> readBack, Supplier<Replay<T>> initial) {
        Replay<T> saved = replay(readBack);
        return saved == null ? initial.get() : saved;
    }

    public long operation(Instant now) {
        return audit.operation(operation, mcp, now);
    }

    public void record(int status, String resourceType, long resourceId, long operationId, Instant now) {
        audit.record(key, operation, mcp, request, scope, status, resourceType, resourceId, operationId, now);
    }

    public <T> Replay<T> save(int status, String resourceType, long resourceId, long operationId, Instant now, T body) {
        record(status, resourceType, resourceId, operationId, now);
        return new Replay<>(status, body);
    }

    public <T> Replay<T> saveAndRead(int status, String resourceType, long resourceId, long operationId, Instant now,
        Supplier<T> readBack) {
        record(status, resourceType, resourceId, operationId, now);
        return new Replay<>(status, readBack.get());
    }
}
