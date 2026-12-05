package com.planloom.execution.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.execution.mapper.DispositionMapper;
import com.planloom.execution.mapper.ExecutionSegmentMapper;
import com.planloom.execution.mapper.UnplannedActivityMapper;
import com.planloom.execution.model.entity.Disposition;
import com.planloom.execution.model.entity.ExecutionSegment;
import com.planloom.execution.model.entity.UnplannedActivity;
import com.planloom.execution.model.enums.UnplannedActivityBlockReason;
import com.planloom.execution.model.vo.UnplannedActivityDeletionPreviewVO;
import com.planloom.execution.service.ExecutionService;
import com.planloom.execution.service.UnplannedActivityDeletionService;
import com.planloom.repetition.service.ReviewPassDeletionService;
import com.planloom.repetition.service.ReviewPassDeletionService.Pass;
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
public class UnplannedActivityDeletionServiceImpl implements UnplannedActivityDeletionService {

    private final UnplannedActivityMapper activities;
    private final ExecutionSegmentMapper segments;
    private final DispositionMapper dispositions;
    private final ReviewPassDeletionService passes;
    private final ExecutionService execution;

    @Override
    @Transactional(readOnly = true)
    public UnplannedActivityDeletionPreviewVO preview(long id) {
        return inspect(load(id)).preview();
    }

    @Override
    @Transactional(rollbackFor = RuntimeException.class)
    public void delete(long id) {
        UnplannedActivity activity = load(id);
        Impact impact = inspect(activity);
        if (impact.preview().blockedReasons().contains(UnplannedActivityBlockReason.CARRIES_REVIEW_PASS)) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.ACTIVITY_HAS_REVIEW_PASS, "活动仍承载有效的复习达标");
        }
        if (!impact.preview().deletable()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.RECORD_NOT_VOIDED, "请先作废计划外活动");
        }
        passes.removeRevokedForActivity(id);
        for (ExecutionSegment segment : impact.segments()) {
            execution.deleteSegmentFacts(segment);
        }
        dispositions.delete(Wrappers.<Disposition>query().eq("unplanned_activity_id", id));
        activities.deleteById(id);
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
        List<Long> revoked = reviewPasses.stream().filter(pass -> pass.revokedAt() != null).map(Pass::id).toList();
        return new Impact(new UnplannedActivityDeletionPreviewVO(Long.toString(id), blockers.isEmpty(), blockers,
            rows.size(), dispositionsForActivity.size(), revoked.size()),
            rows);
    }

    private UnplannedActivity load(long id) {
        UnplannedActivity activity = activities.selectById(id);
        if (activity == null) {
            throw new BusinessException(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "找不到计划外活动");
        }
        return activity;
    }

    private record Impact(UnplannedActivityDeletionPreviewVO preview, List<ExecutionSegment> segments) {
    }
}
