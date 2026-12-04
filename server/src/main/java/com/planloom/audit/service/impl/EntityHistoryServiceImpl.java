package com.planloom.audit.service.impl;

import com.planloom.audit.converter.HistoryValueConverter;
import com.planloom.audit.mapper.EntityHistoryMapper;
import com.planloom.audit.mapper.EntityHistoryMapper.CorrectionRow;
import com.planloom.audit.mapper.EntityHistoryMapper.Cursor;
import com.planloom.audit.mapper.EntityHistoryMapper.DeletionRow;
import com.planloom.audit.mapper.EntityHistoryMapper.EvidenceRow;
import com.planloom.audit.mapper.EntityHistoryMapper.OperationRow;
import com.planloom.audit.mapper.EntityHistoryMapper.PlanItemCompletionRow;
import com.planloom.audit.mapper.EntityHistoryMapper.OperationQuery;
import com.planloom.audit.mapper.EntityHistoryMapper.OperationSource;
import com.planloom.audit.mapper.EntityHistoryMapper.ProposalRow;
import com.planloom.audit.mapper.EntityHistoryMapper.ReferenceTable;
import com.planloom.audit.mapper.EntityHistoryMapper.ReviewPassRow;
import com.planloom.audit.mapper.EntityHistoryMapper.RevisionRow;
import com.planloom.audit.mapper.EntityHistoryMapper.ScopeEntry;
import com.planloom.audit.model.enums.HistoryEntityType;
import com.planloom.audit.model.enums.HistoryField;
import com.planloom.audit.model.enums.HistoryOperationType;
import com.planloom.audit.model.vo.HistoryEntryVO;
import com.planloom.audit.model.vo.HistoryEntryVO.ContentVersion;
import com.planloom.audit.model.vo.HistoryEntryVO.Deletion;
import com.planloom.audit.model.vo.HistoryEntryVO.HistoryChangeVO;
import com.planloom.audit.model.vo.HistoryEntryVO.HistoryProposalVO;
import com.planloom.audit.model.vo.HistoryEntryVO.HistoryViaPendingChangeVO;
import com.planloom.audit.model.vo.HistoryEntryVO.PlanItemCompletionVO;
import com.planloom.audit.model.vo.HistoryPageVO;
import com.planloom.audit.service.EntityHistoryService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldValue;
import com.planloom.common.exception.FieldValue.AttributionCorrectionValue;
import com.planloom.common.exception.FieldValue.ReviewPassValue;
import com.planloom.common.exception.PreviewRefVO;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import java.nio.ByteBuffer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 在同一个只读事务内以操作为粒度组装对象历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class EntityHistoryServiceImpl implements EntityHistoryService {
    /** 公共详情页只读同一流的前两条。 */
    private static final int RECENT_LIMIT = 2;
    /** 当前单例在 SQLite 中的真实主键。 */
    private static final long SINGLETON_ID = 1L;
    /** 路径中指向当前单例的定位符。 */
    private static final String CURRENT_LOCATOR = "current";
    /** 版本、对象类型、对象 ID、发生时刻和操作 ID。 */
    private static final int CURSOR_BYTES = 2 + 3 * Long.BYTES;
    private static final Comparator<OperationRow> ORDER = Comparator.comparingLong(OperationRow::occurredAt)
        .thenComparingLong(OperationRow::id).reversed();
    private static final List<String> OPERATIONS =
        Arrays.stream(HistoryOperationType.values()).map(Enum::name).toList();
    private static final List<String> FIELDS = HistoryField.storageNames();
    private static final Set<HistoryOperationType> PASS_OPERATIONS =
        Set.of(HistoryOperationType.CONFIRM_REVIEW_PASS, HistoryOperationType.UNDO_REVIEW_PASS);

    private final EntityHistoryMapper mapper;
    private final HistoryValueConverter values;

    @Override
    public HistoryPageVO page(HistoryEntityType type, String entityId, String before, int limit) {
        long id = parseId(type, entityId);
        Scope scope = scope(type, id);
        if (mapper.deletions(List.of(one(scope.type(), id))).stream().anyMatch(row -> row.field() == null)) {
            throw new BusinessException(HttpStatus.GONE, ProblemCode.RESOURCE_DELETED, "该对象已永久删除");
        }
        OperationQuery query = scope.query();
        long total = scope.sources().stream().mapToLong(source -> mapper.operationTotal(source, query)).sum();
        if (total == 0 && mapper.names(table(scope.type()), List.of(id)).isEmpty()) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到对象或变更历史");
        }
        PageRows page = load(scope, decode(type, id, before), limit);
        OperationRow last = page.rows().isEmpty() ? null : page.rows().getLast();
        return new HistoryPageVO(entries(scope, page.rows()), total,
            page.more() && last != null ? encode(type, id, last) : null);
    }

    @Override
    public List<HistoryEntryVO> recent(HistoryEntityType type, long id) {
        Scope scope = scope(type, id);
        return entries(scope, load(scope, null, RECENT_LIMIT).rows());
    }

    private Scope scope(HistoryEntityType type, long id) {
        RefTargetType target = type.referenceType();
        List<ScopeEntry> groups = new ArrayList<>();
        groups.add(one(target, id));
        if (type == HistoryEntityType.GOAL) {
            List<Long> phases = mapper.goalChildren(ReferenceTable.PHASE, id);
            List<Long> milestones = mapper.goalChildren(ReferenceTable.MILESTONE, id);
            add(groups, RefTargetType.PHASE, phases);
            add(groups, RefTargetType.MILESTONE, milestones);
            if (!phases.isEmpty() || !milestones.isEmpty()) {
                List<Long> conditions = mapper.goalConditions(phases, milestones);
                add(groups, RefTargetType.OUTCOME_CONDITION, conditions);
                if (!conditions.isEmpty()) {
                    add(groups, RefTargetType.OUTCOME_EVIDENCE, mapper.goalEvidence(conditions));
                }
            }
        }
        List<Long> sequences = switch (type) {
            case REVIEW_SEQUENCE -> List.of(id);
            case TASK -> mapper.reviewSequences(id);
            default -> List.of();
        };
        return new Scope(target, id, List.copyOf(groups), sequences);
    }

    private PageRows load(Scope scope, Cursor before, int limit) {
        OperationQuery query = scope.query();
        List<OperationRow> rows = scope.sources().stream()
            .flatMap(source -> mapper.operations(source, query, before, limit + 1).stream())
            .distinct().sorted(ORDER).limit((long)limit + 1).toList();
        return new PageRows(rows.stream().limit(limit).toList(), rows.size() > limit);
    }

    private List<HistoryEntryVO> entries(Scope scope, List<OperationRow> operations) {
        if (operations.isEmpty()) {
            return List.of();
        }
        List<Long> ids = operations.stream().map(OperationRow::id).toList();
        List<RevisionRow> revisions = mapper.revisions(scope.entries(), scope.parent(), ids, FIELDS);
        Map<Long, ProposalRow> proposals = scope.proposes()
            ? mapper.proposals(ids).stream()
                .collect(Collectors.toMap(ProposalRow::operationId, Function.identity(), (first, second) -> first))
            : Map.of();
        Map<Long, ProposalRow> applied = scope.proposes()
            ? mapper.appliedSources(ids).stream()
                .collect(Collectors.toMap(ProposalRow::operationId, Function.identity(), (first, second) -> first))
            : Map.of();
        Map<Long, List<DeletionRow>> deletions = scope.ownsDeletions()
            ? mapper.ownedDeletions(scope.type(), scope.id(), ids).stream()
                .collect(Collectors.groupingBy(DeletionRow::operationId))
            : Map.of();
        Long currentContent = scope.type() == RefTargetType.RULE && revisions.stream().anyMatch(
            EntityHistoryServiceImpl::changesRuleContent) ? mapper.ruleContentOperation(scope.id(), OPERATIONS) : null;
        Map<Long, List<ReviewPassRow>> passes = HashMap.newHashMap(ids.size());
        if (!scope.sequences().isEmpty()
            && operations.stream().anyMatch(row -> PASS_OPERATIONS.contains(row.operationType()))) {
            for (ReviewPassRow pass : mapper.reviewPasses(scope.sequences(), ids)) {
                passes.computeIfAbsent(pass.operationId(), ignored -> new ArrayList<>()).add(pass);
                if (pass.revokedOperationId() != null) {
                    passes.computeIfAbsent(pass.revokedOperationId(), ignored -> new ArrayList<>()).add(pass);
                }
            }
        }
        Map<Long, CorrectionRow> corrections = scope.includesCorrections() && operations.stream()
            .anyMatch(row -> row.operationType() == HistoryOperationType.CORRECT_TASK_ATTRIBUTION_HISTORY)
                ? mapper.corrections(ids).stream()
                    .collect(Collectors.toMap(CorrectionRow::operationId, Function.identity()))
                : Map.of();
        List<Long> completionIds = scope.type() == RefTargetType.TASK ? operations.stream()
            .filter(row -> row.operationType() == HistoryOperationType.COMPLETE_PLAN_ITEM_WITH_TASK)
            .map(OperationRow::id).toList() : List.of();
        Map<Long, PlanItemCompletionVO> completions = completionIds.isEmpty() ? Map.of()
            : mapper.planItemCompletions(completionIds, scope.id()).stream()
                .collect(Collectors.toMap(PlanItemCompletionRow::operationId, row -> new PlanItemCompletionVO(
                    Long.toString(row.planItemId()),
                    row.stoppedSegmentId() == null ? null : Long.toString(row.stoppedSegmentId()),
                    row.reviewSequenceId())));
        Entries data = new Entries(revisions.stream().collect(Collectors.groupingBy(RevisionRow::operationId)),
            proposals, applied, deletions, passes, corrections,
            resolve(scope, revisions, proposals, deletions, passes, corrections), currentContent, completions);
        return operations.stream().map(operation -> entry(scope, data, operation)).toList();
    }

    private HistoryEntryVO entry(Scope scope, Entries data, OperationRow operation) {
        long id = operation.id();
        ProposalRow proposed = data.proposals().get(id);
        ProposalRow executed = data.applied().get(id);
        List<RevisionRow> revisions = data.revisions().getOrDefault(id, List.of());
        DeletionRow deletion = data.deletions().getOrDefault(id, List.of()).stream()
            .filter(row -> deletionType(operation.operationType()) == row.entityType()).findFirst().orElse(null);
        List<ReviewPassRow> passes = data.passes().getOrDefault(id, List.of());
        CorrectionRow correction = proposed == null ? data.corrections().get(id) : null;
        Key subject;
        if (proposed != null) {
            subject = new Key(proposed.targetType(), proposed.targetId());
        } else if (deletion != null) {
            subject = new Key(deletion.entityType(), deletion.entityId());
        } else if (!passes.isEmpty()) {
            subject = new Key(RefTargetType.REVIEW_SEQUENCE, passes.getFirst().reviewSequenceId());
        } else if (correction != null) {
            subject = new Key(RefTargetType.TASK, correction.taskId());
        } else {
            subject = subject(scope, revisions, operation.operationType());
        }
        List<HistoryChangeVO> changes = new ArrayList<>();
        for (ReviewPassRow pass : passes) {
            changes.add(passChange(pass, data.references(),
                operation.operationType() == HistoryOperationType.UNDO_REVIEW_PASS));
        }
        if (correction != null) {
            changes.add(correctionChange(correction, data.references()));
        }
        if (proposed == null && deletion == null) {
            revisions.stream()
                .filter(row -> !data.references().get(row.entityType(), row.entityId()).deleted())
                .map(row -> change(row, data.references())).forEach(changes::add);
            changes.sort(Comparator.comparing((HistoryChangeVO change) -> change.subject().type().name())
                .thenComparingLong(change -> Long.parseLong(change.subject().id()))
                .thenComparing(HistoryChangeVO::field));
        }
        ContentVersion version = null;
        if (scope.type() == RefTargetType.RULE && proposed == null
            && revisions.stream().anyMatch(EntityHistoryServiceImpl::changesRuleContent)) {
            version =
                Objects.equals(id, data.currentRuleContent()) ? ContentVersion.CURRENT : ContentVersion.SUPERSEDED;
        }
        return new HistoryEntryVO(Long.toString(id), Instant.ofEpochMilli(operation.occurredAt()), operation.channel(),
            operation.clientLabel(), operation.operationType(), data.references().get(subject), changes, via(executed),
            proposal(proposed), deletion == null ? null : Deletion.PERMANENT, version, data.completions().get(id));
    }

    private static boolean changesRuleContent(RevisionRow row) {
        HistoryField field = HistoryField.stored(row.field());
        return row.entityType() == RefTargetType.RULE && (field == HistoryField.BODY || field == HistoryField.SCOPE)
            && !Objects.equals(row.oldValue(), row.newValue());
    }

    private HistoryChangeVO change(RevisionRow row, References names) {
        Key key = new Key(row.entityType(), row.entityId());
        HistoryField field = HistoryField.stored(row.field());
        boolean deleted = names.clearedFields().getOrDefault(key, Set.of()).contains(row.field());
        return new HistoryChangeVO(names.get(key), field,
            deleted ? null : values.value(field, row.oldValue(), names::get, names.evidence()::get),
            deleted ? null : values.value(field, row.newValue(), names::get, names.evidence()::get), deleted,
            HistoryField.extendedRound(row.field()));
    }

    private static HistoryChangeVO passChange(ReviewPassRow pass, References names, boolean undo) {
        Key carrier = carrier(pass);
        PreviewRefVO subject = names.get(RefTargetType.REVIEW_SEQUENCE, pass.reviewSequenceId());
        FieldValue value = FieldValue.reviewPass(
            new ReviewPassValue(pass.roundNo(), pass.completionBusinessDate(), names.get(carrier),
                undo ? Long.toString(pass.operationId()) : null));
        return new HistoryChangeVO(subject, HistoryField.REVIEW_PASS, undo ? value : null, undo ? null : value, false);
    }

    private static HistoryChangeVO correctionChange(CorrectionRow correction, References names) {
        PreviewRefVO task = names.get(RefTargetType.TASK, correction.taskId());
        PreviewRefVO target =
            correction.toGoalId() == null ? null : names.get(RefTargetType.GOAL, correction.toGoalId());
        FieldValue value = FieldValue.attributionCorrection(new AttributionCorrectionValue(task,
            correction.dateFrom(), correction.dateTo(), names.get(RefTargetType.GOAL, correction.fromGoalId()),
            target));
        return new HistoryChangeVO(task, HistoryField.ATTRIBUTION_CORRECTION, null, value, false);
    }

    private static Key carrier(ReviewPassRow pass) {
        return pass.planItemId() == null ? new Key(RefTargetType.UNPLANNED_ACTIVITY, pass.unplannedActivityId())
            : new Key(RefTargetType.PLAN_ITEM, pass.planItemId());
    }

    private References resolve(Scope scope, List<RevisionRow> revisions, Map<Long, ProposalRow> proposals,
        Map<Long, List<DeletionRow>> deletions, Map<Long, List<ReviewPassRow>> passes,
        Map<Long, CorrectionRow> corrections) {
        Map<RefTargetType, Set<Long>> keys = new EnumMap<>(RefTargetType.class);
        BiFunction<RefTargetType, Long, PreviewRefVO> collect = (type, id) -> {
            keys.computeIfAbsent(type, ignored -> new HashSet<>()).add(id);
            return new PreviewRefVO(type, Long.toString(id), null, false);
        };
        collect.apply(scope.type(), scope.id());
        for (RevisionRow row : revisions) {
            collect.apply(row.entityType(), row.entityId());
            HistoryField field = HistoryField.stored(row.field());
            values.value(field, row.oldValue(), collect, ignored -> null);
            values.value(field, row.newValue(), collect, ignored -> null);
        }
        proposals.values().forEach(row -> collect.apply(row.targetType(), row.targetId()));
        deletions.values().forEach(rows -> rows.forEach(row -> collect.apply(row.entityType(), row.entityId())));
        passes.values().stream().flatMap(List::stream).forEach(pass -> {
            collect.apply(RefTargetType.REVIEW_SEQUENCE, pass.reviewSequenceId());
            Key carrier = carrier(pass);
            collect.apply(carrier.type(), carrier.id());
        });
        corrections.values().forEach(correction -> {
            collect.apply(RefTargetType.TASK, correction.taskId());
            collect.apply(RefTargetType.GOAL, correction.fromGoalId());
            if (correction.toGoalId() != null) {
                collect.apply(RefTargetType.GOAL, correction.toGoalId());
            }
        });
        Set<Long> evidenceIds = keys.getOrDefault(RefTargetType.OUTCOME_EVIDENCE, Set.of());
        Map<Long, EvidenceRow> evidence = evidenceIds.isEmpty() ? Map.of()
            : mapper.evidence(List.copyOf(evidenceIds)).stream()
                .collect(Collectors.toMap(EvidenceRow::id, Function.identity()));
        evidence.values().stream().map(EvidenceRow::taskId).filter(Objects::nonNull)
            .forEach(id -> collect.apply(RefTargetType.TASK, id));
        List<ScopeEntry> refs = keys.entrySet().stream()
            .map(entry -> new ScopeEntry(entry.getKey(), List.copyOf(entry.getValue()))).toList();
        int referenceCount = refs.stream().mapToInt(group -> group.ids().size()).sum();
        Map<Key, Set<String>> cleared = HashMap.newHashMap(referenceCount);
        Set<Key> whole = new HashSet<>();
        mapper.deletions(refs).forEach(row -> {
            Key key = new Key(row.entityType(), row.entityId());
            if (row.field() == null) {
                whole.add(key);
            } else {
                cleared.computeIfAbsent(key, ignored -> new HashSet<>()).add(row.field());
            }
        });
        Map<Key, PreviewRefVO> names = HashMap.newHashMap(referenceCount);
        for (ScopeEntry group : refs) {
            Map<Long, String> found = HashMap.newHashMap(group.ids().size());
            mapper.names(table(group.type()), group.ids()).forEach(row -> found.put(row.id(), row.name()));
            for (long id : group.ids()) {
                Key key = new Key(group.type(), id);
                boolean deleted = whole.contains(key);
                String name = deleted || cleared.getOrDefault(key, Set.of()).contains(nameField(group.type()))
                    ? null : found.get(id);
                names.put(key, new PreviewRefVO(group.type(), Long.toString(id), name, deleted));
            }
        }
        Map<Long, EvidenceRow> visibleEvidence = evidence.entrySet().stream().filter(entry -> {
            Key key = new Key(RefTargetType.OUTCOME_EVIDENCE, entry.getKey());
            return !whole.contains(key) && cleared.getOrDefault(key, Set.of()).isEmpty();
        }).collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        return new References(names, cleared, visibleEvidence);
    }

    private static String nameField(RefTargetType type) {
        return switch (type) {
            case OUTCOME_CONDITION -> "content";
            case DECISION -> "question";
            case UNPLANNED_ACTIVITY -> "name";
            default -> "name";
        };
    }

    private static Key subject(Scope scope, List<RevisionRow> revisions, HistoryOperationType operation) {
        RefTargetType preferred = preferredSubject(scope.type(), operation);
        return revisions.stream().filter(row -> row.entityType() == preferred)
            .map(row -> new Key(row.entityType(), row.entityId())).findFirst()
            .orElseGet(() -> new Key(scope.type(), scope.id()));
    }

    private static RefTargetType preferredSubject(RefTargetType type, HistoryOperationType operation) {
        return switch (operation) {
            case CREATE_PHASE, UPDATE_PHASE, UPDATE_PHASE_INFO -> RefTargetType.PHASE;
            case CREATE_MILESTONE, UPDATE_MILESTONE, UPDATE_MILESTONE_INFO, PAUSE_MILESTONE, RESUME_MILESTONE,
                CANCEL_MILESTONE, ACHIEVE_MILESTONE, UNDO_MILESTONE_ACHIEVEMENT -> RefTargetType.MILESTONE;
            case RECORD_OUTCOME_EVIDENCE, WITHDRAW_OUTCOME_EVIDENCE -> RefTargetType.OUTCOME_CONDITION;
            default -> type;
        };
    }

    private static RefTargetType deletionType(HistoryOperationType operation) {
        return switch (operation) {
            case DELETE_GOAL -> RefTargetType.GOAL;
            case DELETE_PHASE -> RefTargetType.PHASE;
            case DELETE_MILESTONE -> RefTargetType.MILESTONE;
            case DELETE_TASK -> RefTargetType.TASK;
            default -> null;
        };
    }

    private static HistoryViaPendingChangeVO via(ProposalRow row) {
        return row == null ? null : new HistoryViaPendingChangeVO(Long.toString(row.id()), row.changeType(),
            Instant.ofEpochMilli(row.proposedAt()), row.proposedChannel(), row.proposedClientLabel());
    }

    private static HistoryProposalVO proposal(ProposalRow row) {
        return row == null ? null : new HistoryProposalVO(Long.toString(row.id()), row.changeType(), row.status(),
            row.resolvedAt() == null ? null : Instant.ofEpochMilli(row.resolvedAt()));
    }

    private static void add(List<ScopeEntry> groups, RefTargetType type, List<Long> ids) {
        if (!ids.isEmpty()) {
            groups.add(new ScopeEntry(type, ids));
        }
    }

    private static ScopeEntry one(RefTargetType type, long id) {
        return new ScopeEntry(type, List.of(id));
    }

    private static ReferenceTable table(RefTargetType type) {
        return ReferenceTable.valueOf(type.name());
    }

    private static long parseId(HistoryEntityType type, String entityId) {
        if (type.singleton() && CURRENT_LOCATOR.equals(entityId)) {
            return SINGLETON_ID;
        }
        if (!type.singleton() && !CURRENT_LOCATOR.equals(entityId)) {
            try {
                return Long.parseLong(entityId);
            } catch (NumberFormatException failure) {
                throw invalid("无效的对象标识");
            }
        }
        throw invalid("此对象类型不支持该标识");
    }

    private static String encode(HistoryEntityType type, long id, OperationRow operation) {
        return Base64.getUrlEncoder().withoutPadding()
            .encodeToString(ByteBuffer.allocate(CURSOR_BYTES).put((byte)1).put((byte)type.ordinal()).putLong(id)
                .putLong(operation.occurredAt()).putLong(operation.id()).array());
    }

    private static Cursor decode(HistoryEntityType type, long id, String raw) {
        if (raw == null) {
            return null;
        }
        try {
            ByteBuffer bytes = ByteBuffer.wrap(Base64.getUrlDecoder().decode(raw));
            if (bytes.remaining() == CURSOR_BYTES && bytes.get() == 1 && bytes.get() == type.ordinal()
                && bytes.getLong() == id) {
                return new Cursor(bytes.getLong(), bytes.getLong());
            }
        } catch (IllegalArgumentException failure) {
            throw invalid("无效的历史游标");
        }
        throw invalid("无效的历史游标");
    }

    private static BusinessException invalid(String detail) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, detail);
    }

    private record Scope(RefTargetType type, long id, List<ScopeEntry> entries, List<Long> sequences) {
        String parent() {
            return type == RefTargetType.TASK ? "\"" + id + "\"" : null;
        }

        boolean proposes() {
            return type == RefTargetType.GOAL || type == RefTargetType.RULE || type == RefTargetType.TASK;
        }

        boolean ownsDeletions() {
            return type == RefTargetType.GOAL || type == RefTargetType.TASK;
        }

        boolean includesCorrections() {
            return type == RefTargetType.TASK || type == RefTargetType.GOAL;
        }

        List<ScopeEntry> proposalScope() {
            return entries.stream().filter(group -> group.type() == type || group.type() == RefTargetType.MILESTONE)
                .toList();
        }

        List<OperationSource> sources() {
            List<OperationSource> result = new ArrayList<>();
            result.add(OperationSource.REVISION);
            if (proposes()) {
                result.add(OperationSource.PROPOSAL);
            }
            if (ownsDeletions()) {
                result.add(OperationSource.DELETION);
            }
            if (!sequences.isEmpty()) {
                result.add(OperationSource.REVIEW_PASS);
            }
            if (includesCorrections()) {
                result.add(OperationSource.CORRECTION);
            }
            return result;
        }

        OperationQuery query() {
            return new OperationQuery(type, id, entries, proposalScope(), sequences, parent(), FIELDS, revisionTypes(),
                OPERATIONS);
        }

        List<String> revisionTypes() {
            // 真实业务事实给这些写入提供了独立入口，字段修订只用来展开条目。
            return Arrays.stream(HistoryOperationType.values()).filter(op -> switch (op) {
                case DELETE_PHASE, DELETE_MILESTONE -> type != RefTargetType.GOAL;
                case DELETE_TASK -> type != RefTargetType.TASK;
                case CONFIRM_REVIEW_PASS, UNDO_REVIEW_PASS -> sequences.isEmpty();
                case CORRECT_TASK_ATTRIBUTION_HISTORY -> !includesCorrections();
                default -> true;
            }).map(Enum::name).toList();
        }
    }

    private record PageRows(List<OperationRow> rows, boolean more) {
    }

    private record Entries(Map<Long, List<RevisionRow>> revisions, Map<Long, ProposalRow> proposals,
        Map<Long, ProposalRow> applied, Map<Long, List<DeletionRow>> deletions, Map<Long, List<ReviewPassRow>> passes,
        Map<Long, CorrectionRow> corrections, References references, Long currentRuleContent,
        Map<Long, PlanItemCompletionVO> completions) {
    }

    private record Key(RefTargetType type, long id) {
    }

    private record References(Map<Key, PreviewRefVO> names, Map<Key, Set<String>> clearedFields,
        Map<Long, EvidenceRow> evidence) {
        PreviewRefVO get(Key key) {
            return names.get(key);
        }

        PreviewRefVO get(RefTargetType type, Long id) {
            return get(new Key(type, id));
        }
    }
}
