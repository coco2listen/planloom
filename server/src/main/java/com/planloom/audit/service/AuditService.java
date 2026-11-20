package com.planloom.audit.service;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.planloom.audit.mapper.AuditMapper;
import com.planloom.common.exception.BusinessException;
import com.planloom.generated.model.LastChange;
import com.planloom.generated.model.OperationChannel;
import com.planloom.generated.model.ProblemCode;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Function;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class AuditService {
    private final AuditMapper mapper;
    private final IdentifierGenerator identifiers;
    private final ObjectMapper json;

    public record Replay<T>(int status, T body) {}
    public record ReplayRecord(String resourceType, long resourceId, long operationId) {}

    public long operation(String operationId, boolean mcp, Instant now) {
        long id = identifiers.nextId(operationId).longValue();
        String type = operationId.replaceAll("([a-z0-9])([A-Z])", "$1_$2").toUpperCase(Locale.ROOT);
        mapper.insertOperation(id, channel(mcp), type, now.toEpochMilli());
        return id;
    }

    public <T> Replay<T> replay(String key, String operationId, boolean mcp, Object request,
                                Object scope, Function<ReplayRecord, T> readBack) {
        var saved = mapper.request(key);
        if (saved == null) {
            return null;
        }
        if (!saved.channel().equals(channel(mcp))
                || !saved.requestFingerprint().equals(fingerprint(operationId, request, scope))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, ProblemCode.IDEMPOTENCY_KEY_REUSED,
                    "该幂等键已用于其他请求");
        }
        var resource = new ReplayRecord(saved.resourceType(), saved.resourceId(), saved.operationId());
        return new Replay<>(saved.httpStatus(), readBack.apply(resource));
    }

    public void record(String key, String operationId, boolean mcp, Object request, Object scope,
                       int status, String resourceType, long resourceId, long recordId, Instant now) {
        mapper.insertRequest(key, channel(mcp), fingerprint(operationId, request, scope), status,
                resourceType, resourceId, recordId, now.toEpochMilli());
    }

    public void revision(long operationId, String entityType, long entityId, long version,
                         String field, Object before, Object after) {
        mapper.insertRevision(identifiers.nextId(field).longValue(), operationId, entityType,
                entityId, version, field, serialize(before), serialize(after));
    }

    public Optional<LastChange> source(String entityType, long id, String field, long baseVersion) {
        return Optional.ofNullable(mapper.source(entityType, id, field, baseVersion)).map(AuditService::change);
    }

    public LastChange source(long operationId) {
        return change(mapper.operation(operationId));
    }

    public String previewBasis(String operationId, Object facts) {
        return "pv1:" + fingerprint(operationId, facts, null);
    }

    private String serialize(Object value) {
        return value == null ? null : json.writeValueAsString(value);
    }

    private String fingerprint(String operationId, Object request, Object scope) {
        byte[] material = json.writeValueAsBytes(Arrays.asList(operationId, scope, request));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(material));
        } catch (NoSuchAlgorithmException unavailable) {
            throw new IllegalStateException(unavailable);
        }
    }

    private static LastChange change(AuditMapper.Change change) {
        return new LastChange().channel(OperationChannel.valueOf(change.channel()))
                .clientLabel(change.clientLabel()).changedAt(Instant.ofEpochMilli(change.occurredAt()).atOffset(ZoneOffset.UTC));
    }

    private static String channel(boolean mcp) {
        return mcp ? "MCP" : "WEB";
    }
}
