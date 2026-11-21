package com.planloom.execution.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.audit.service.AuditService;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.RefTargetType;
import com.planloom.common.exception.VersionConflict;
import com.planloom.execution.mapper.DispositionMapper;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.Disposition;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;
import com.planloom.goal.model.vo.ResidualNoticeVO.ResidualTextMatchVO;
import com.planloom.goal.service.RouteDeletionResidue;
import com.planloom.repetition.service.ReviewPassDeletionService;
import com.planloom.repetition.service.ReviewPassDeletionService.Pass;
import com.planloom.snapshot.model.enums.SnapshotStaleCause;
import com.planloom.snapshot.service.SnapshotStateService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 对计划外活动永久删除进行纯读预览与事务内复核。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class UnplannedActivityDeletionService {
    /** 永久删除活动的契约操作标识。 */
    private static final String OPERATION = "deleteUnplannedActivity";
    /** 审计中计划外活动的实体类型。 */
    private static final String RESOURCE = "UNPLANNED_ACTIVITY";

    private final UnplannedActivityMapper activities;
    private final ExecutionSegmentMapper segments;
    private final DispositionMapper dispositions;
    private final ReviewPassDeletionService passes;
    private final RouteDeletionResidue residue;
    private final AuditService audit;
    private final ExecutionService execution;
    private final SnapshotStateService snapshots;
    private final Clock clock;

    /**
     * 在一个读取事务中核对删除范围、阻断和自由文本匹配。
     *
     * @param id 计划外活动标识
     * @return 仅供展示和下一步确认使用的预览
     */
    @Transactional(readOnly = true)
    public UnplannedActivityDeletionPreviewVO preview(long id) {
        return inspect(load(id)).preview();
    }

    /**
     * 重新核对用户确认的预览后，删除活动和允许随之删除的记录。
     *
     * @param id 计划外活动标识
     * @param baseVersion 用户确认时看到的版本
     * @param previewBasis 用户确认的预览依据
     * @param key 原始幂等键
     * @return 本次请求是否实际删除，用于提交后刷新
     */
    @Transactional(rollbackFor = RuntimeException.class)
    public boolean delete(long id, long baseVersion, String previewBasis, String key) {
        List<Object> request = List.of(baseVersion, previewBasis);
        if (audit.replay(key, OPERATION, false, request, id, saved -> null) != null) {
            return false;
        }
        UnplannedActivity activity = load(id);
        if (activity.getVersion() != baseVersion) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.VERSION_CONFLICT, "活动版本已变化",
                problem -> problem.setVersionConflict(
                    new VersionConflict(activity.getVersion(), VersionConflict.OperationEnum.DELETE, List.of())));
        }
        Impact impact = inspect(activity);
        if (!impact.preview().previewBasis().equals(previewBasis)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.PREVIEW_OUTDATED, "删除范围已变化，请重新预览");
        }
        if (impact.preview().blockedReasons().contains(UnplannedActivityBlockReason.CARRIES_REVIEW_PASS)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.ACTIVITY_HAS_REVIEW_PASS, "活动仍承载有效的复习达标");
        }
        if (!impact.preview().deletable()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.RECORD_NOT_VOIDED, "请先作废计划外活动");
        }
        Instant now = clock.instant();
        long operation = audit.operation(OPERATION, false, now);
        passes.removeRevokedForActivity(id);
        for (long segment : impact.segmentIds()) {
            execution.deleteSegmentFacts(segment, operation, now);
        }
        dispositions.delete(Wrappers.<Disposition>query().eq("unplanned_activity_id", id));
        for (long disposition : impact.dispositionIds()) {
            audit.recordDeletion(operation, "DISPOSITION", disposition, null, now);
        }
        for (long pass : impact.revokedPassIds()) {
            audit.recordDeletion(operation, "REVIEW_PASS", pass, null, now);
        }
        activities.deleteById(id);
        audit.recordDeletion(operation, RESOURCE, id, null, now);
        snapshots.markStale(SnapshotStaleCause.PERMANENT_DELETION, now);
        audit.record(key, OPERATION, false, request, id, HttpStatus.OK.value(), RESOURCE, id, operation, now);
        return true;
    }

    private Impact inspect(UnplannedActivity activity) {
        long id = activity.getId();
        List<ExecutionSegment> rows = segments.selectList(Wrappers.<ExecutionSegment>query()
            .eq("unplanned_activity_id", id).orderByAsc("id"));
        List<Disposition> dispositionsForActivity = dispositions.selectList(Wrappers.<Disposition>query()
            .eq("unplanned_activity_id", id).orderByAsc("id"));
        List<Pass> reviewPasses = passes.forActivity(id);
        List<UnplannedActivityBlockReason> blockers = new ArrayList<>(3);
        if (activity.getVoidedAt() == null) {
            blockers.add(UnplannedActivityBlockReason.NOT_VOIDED);
        }
        if (rows.stream().anyMatch(segment -> segment.getEndedAt() == null && segment.getVoidedAt() == null)) {
            blockers.add(UnplannedActivityBlockReason.TIMER_RUNNING);
        }
        if (reviewPasses.stream().anyMatch(pass -> pass.revokedAt() == null)) {
            blockers.add(UnplannedActivityBlockReason.CARRIES_REVIEW_PASS);
        }
        RouteDeletionResidue.Matches matches = residue.find(RefTargetType.UNPLANNED_ACTIVITY, id,
            activity.getName(), List.of(), List.of());
        List<?> allText = matches.facts().stream()
            .filter(text -> !(RESOURCE.equals(text.entityType()) && id == text.entityId())).toList();
        List<ResidualTextMatchVO> visible = matches.notice().matches().stream()
            .filter(text -> !(RESOURCE.equals(text.entityType()) && Long.toString(id).equals(text.entityId())))
            .toList();
        String basis = audit.previewBasis(OPERATION, List.of(id, activity.getVersion(), blockers,
            rows.stream().map(row -> List.of(row.getId(), row.getVersion())).toList(),
            dispositionsForActivity.stream().map(row -> List.of(row.getId(), row.getVersion())).toList(),
            reviewPasses, allText));
        List<Long> revoked = reviewPasses.stream().filter(pass -> pass.revokedAt() != null).map(Pass::id).toList();
        return new Impact(new UnplannedActivityDeletionPreviewVO(Long.toString(id), basis, blockers.isEmpty(), blockers,
            rows.size(), dispositionsForActivity.size(), revoked.size(), visible),
            rows.stream().map(ExecutionSegment::getId).toList(),
            dispositionsForActivity.stream().map(Disposition::getId).toList(), revoked);
    }

    private UnplannedActivity load(long id) {
        UnplannedActivity activity = activities.selectById(id);
        if (activity == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "找不到计划外活动");
        }
        return activity;
    }

    private record Impact(UnplannedActivityDeletionPreviewVO preview, List<Long> segmentIds, List<Long> dispositionIds,
        List<Long> revokedPassIds) {
    }
}
