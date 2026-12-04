package com.planloom.audit.service.impl;

import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.mapper.AuditMapper;
import com.planloom.audit.mapper.DeletionRecordMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import com.planloom.audit.mapper.FieldRevisionMapper;
import com.planloom.audit.mapper.IdempotencyRecordMapper;
import com.planloom.audit.mapper.OperationRecordMapper;
import com.planloom.audit.model.entity.FieldRevision;
import com.planloom.audit.model.entity.IdempotencyRecord;
import com.planloom.audit.model.entity.OperationRecord;
import com.planloom.audit.model.enums.LastChange;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Stream;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * 通过操作记录、字段修订与请求指纹实现变更追溯和幂等重放。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
@RequiredArgsConstructor
public class AuditServiceImpl implements AuditService {
    /** 以提议为资源的写入可能因永久删除其主目标而无法读回。 */
    private static final String PENDING_CHANGE = "PENDING_CHANGE";
    /** 重放目标、任务或提议写入时，整行删除优先于普通回读。 */
    private static final Set<String> DELETABLE_REPLAY_RESOURCES = Set.of("GOAL", "TASK", PENDING_CHANGE);

    private final AuditMapper mapper;
    private final OperationRecordMapper operations;
    private final IdempotencyRecordMapper requests;
    private final FieldRevisionMapper revisions;
    private final DeletionRecordMapper deletions;
    private final IdentifierGenerator identifiers;
    private final ObjectMapper json;

    @Override
    public long operation(String operationId, boolean mcp, Instant now) {
        return operation(operationId, channel(mcp), now);
    }

    @Override
    public long systemOperation(String operationId, Instant now) {
        return operation(operationId, OperationChannel.SYSTEM.name(), now);
    }

    private long operation(String operationId, String channel, Instant now) {
        long id = identifiers.nextId(operationId).longValue();
        String type = operationId.replaceAll("([a-z0-9])([A-Z])", "$1_$2").toUpperCase(Locale.ROOT);
        operations.insert(new OperationRecord(id, channel, null, type, now.toEpochMilli()));
        return id;
    }

    @Override
    public <T> Replay<T> replay(String key, String operationId, boolean mcp, Object request,
        Object scope, Function<ReplayRecord, T> readBack) {
        if (key == null) {
            return null;
        }
        IdempotencyRecord saved = requests.selectById(key);
        if (saved == null) {
            return null;
        }
        if (!saved.getChannel().equals(channel(mcp))
            || !saved.getRequestFingerprint().equals(fingerprint(operationId, request, scope))) {
            throw new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.IDEMPOTENCY_KEY_REUSED,
                "该幂等键已用于其他请求");
        }
        String type = saved.getResourceType();
        if (type != null && saved.getResourceId() != null && DELETABLE_REPLAY_RESOURCES.contains(type)) {
            DeletionRecord deletion = deletions.selectOne(Wrappers.<DeletionRecord>query().eq("entity_type", type)
                .eq("entity_id", saved.getResourceId()).isNull("field_name"));
            if (deletion != null && !Objects.equals(deletion.operationId(), saved.getOperationId())) {
                String message = PENDING_CHANGE.equals(type) ? "该提议已永久删除" : "该对象已永久删除";
                throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, message);
            }
        }
        ReplayRecord resource = new ReplayRecord(
            saved.getResourceType(),
            saved.getResourceId(),
            saved.getOperationId());
        return new Replay<>(saved.getHttpStatus(), readBack.apply(resource), false);
    }

    @Override
    public void record(String key, String operationId, boolean mcp, Object request, Object scope,
        int status, String resourceType, long resourceId, long recordId, Instant now) {
        if (key == null) {
            return;
        }
        requests.insert(new IdempotencyRecord(
            key,
            channel(mcp),
            fingerprint(operationId, request, scope),
            status,
            resourceType,
            resourceId,
            recordId,
            now.toEpochMilli()));
    }

    @Override
    public void revision(long operationId, String entityType, long entityId, long version,
        String field, Object before, Object after) {
        revisions.insert(new FieldRevision(
            identifiers.nextId(field).longValue(),
            operationId,
            entityType,
            entityId,
            version,
            field,
            serialize(before),
            serialize(after)));
    }

    @Override
    public void initialRevision(long operationId, String entityType, long entityId, String field, Object value) {
        if (value != null) {
            revision(operationId, entityType, entityId, 0, field, null, value);
        }
    }

    @Override
    public Optional<OperationRevision> operationRevision(long operation, String type, String field) {
        return Optional.ofNullable(revisions.selectOne(Wrappers.<FieldRevision>query()
            .eq("operation_id", operation).eq("entity_type", type).eq("field_name", field)))
            .map(row -> new OperationRevision(row.getEntityId(), row.getEntityVersion(), row.getOldValue(),
                row.getNewValue()));
    }

    @Override
    public Optional<LastChange> source(String entityType, long id, String field, long baseVersion) {
        return Optional.ofNullable(mapper.source(entityType, id, field, baseVersion)).map(AuditServiceImpl::change);
    }

    @Override
    public Map<Long, LastChange> latestFieldSources(String entityType, Collection<Long> ids, String field) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        List<AuditMapper.FieldSource> revisions = mapper.latestFieldSources(entityType, ids.toString(), field);
        Map<Long, LastChange> operations = sources(revisions.stream().map(AuditMapper.FieldSource::operationId)
            .collect(Collectors.toSet()));
        return revisions.stream().collect(Collectors.toMap(AuditMapper.FieldSource::entityId,
            revision -> operations.get(revision.operationId())));
    }

    @Override
    public Map<Long, LastChange> sources(Set<Long> ids) {
        return ids.isEmpty() ? Map.of() : operations.selectByIds(ids).stream()
            .collect(Collectors.toMap(OperationRecord::getId, AuditServiceImpl::change));
    }

    private static LastChange change(OperationRecord operation) {
        return change(new AuditMapper.Change(
            operation.getChannel(),
            operation.getClientLabel(),
            operation.getOccurredAt()));
    }

    @Override
    public LastChange source(long operationId) {
        return change(operations.selectById(operationId));
    }

    @Override
    public String previewBasis(String operationId, Object facts) {
        return "pv1:" + fingerprint(operationId, facts, null);
    }

    @Override
    public void requireCurrentPreview(String current, String supplied, String message) {
        if (!current.equals(supplied)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, message);
        }
    }

    @Override
    public void recordDeletion(long operation, String type, long id, Long goalId, Instant now) {
        recordOwnedDeletion(operation, type, id, goalId == null ? null : "GOAL", goalId, now);
    }

    @Override
    public Optional<DeletionRecord> latestExecutionDeletion(String type, long id, String field,
        LocalDate operationAffectedBusinessDate) {
        return Optional.ofNullable(deletions.latestExecutionDeletion(type, id, field, operationAffectedBusinessDate));
    }

    @Override
    public void recordExecutionDeletionDay(long operation, LocalDate date) {
        deletions.addExecutionBusinessDay(operation, date);
    }

    @Override
    public void recordSoftDeletion(long operation, String type, long id, Long goalId, Instant now) {
        insertDeletion(operation, type, id, goalId == null ? null : "GOAL", goalId, now);
    }

    @Override
    public void recordTaskDeletion(long operation, long id, Long parentId, Instant now) {
        recordOwnedDeletion(operation, "TASK", id, parentId == null ? null : "TASK", parentId, now);
    }

    private void recordOwnedDeletion(long operation, String type, long id, String ownerType, Long ownerId,
        Instant now) {
        revisions.delete(Wrappers.<FieldRevision>query().eq("entity_type", type).eq("entity_id", id));
        insertDeletion(operation, type, id, ownerType, ownerId, now);
    }

    private void insertDeletion(long operation, String type, long id, String ownerType, Long ownerId, Instant now) {
        deletions.insert(new DeletionRecord(identifiers.nextId(type).longValue(), type, id, null, operation,
            now.toEpochMilli(), ownerType, ownerId));
    }

    @Override
    public void recordFieldDeletion(long operation, String type, long id, String field, Instant now,
        String... relatedFields) {
        Set<String> fields = Stream.concat(Stream.of(field), Arrays.stream(relatedFields))
            .collect(Collectors.toSet());
        revisions.delete(Wrappers.<FieldRevision>query().eq("entity_type", type).eq("entity_id", id)
            .in("field_name", fields));
        deletions.insert(new DeletionRecord(identifiers.nextId(type).longValue(), type, id, field, operation,
            now.toEpochMilli(), null, null));
    }

    @Override
    public Optional<LastChange> fieldDeletionSource(String type, long id, String field, long baseVersion,
        long currentVersion) {
        if (baseVersion >= currentVersion) {
            return Optional.empty();
        }
        DeletionRecord deletion = deletions.selectOne(Wrappers.<DeletionRecord>query()
            .eq("entity_type", type).eq("entity_id", id).eq("field_name", field)
            .orderByDesc("id").last("LIMIT 1"));
        if (deletion == null) {
            return Optional.empty();
        }
        // 普通写入的每个新版本都有修订，只有永久删除会留下无修订的版本。
        boolean afterDeletion =
            mapper.countRevisionVersions(type, id, baseVersion, currentVersion) == currentVersion - baseVersion;
        return afterDeletion ? Optional.empty() : Optional.of(source(deletion.operationId()));
    }

    @Override
    public boolean deleted(String type, long id) {
        return deletions.exists(Wrappers.<DeletionRecord>query()
            .eq("entity_type", type).eq("entity_id", id).isNull("field_name"));
    }

    @Override
    public Set<String> previousNames(String type, long id) {
        return revisions.selectList(Wrappers.<FieldRevision>query()
            .eq("entity_type", type).eq("entity_id", id).eq("field_name", "name")).stream()
            .flatMap(row -> Stream.of(row.getOldValue(), row.getNewValue()))
            .filter(Objects::nonNull).map(value -> json.readValue(value, String.class))
            .filter(name -> name != null && !name.isBlank()).collect(Collectors.toSet());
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
        return new LastChange(Instant.ofEpochMilli(change.occurredAt()).atOffset(ZoneOffset.UTC),
            OperationChannel.valueOf(change.channel()), change.clientLabel());
    }

    private static String channel(boolean mcp) {
        return mcp ? "MCP" : "WEB";
    }
}
