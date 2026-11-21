package com.planloom.repetition.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import com.planloom.repetition.service.ReviewPassDeletionService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 提供永久删除承载记录所需的复习达标事实和清理。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class ReviewPassDeletionServiceImpl implements ReviewPassDeletionService {
    private final ReviewPassMapper passes;

    @Override
    public List<Pass> forActivity(long id) {
        return passes.selectList(Wrappers.<ReviewPass>query().eq("unplanned_activity_id", id)
            .orderByAsc("id")).stream().map(
                pass -> new Pass(pass.getId(), pass.getReviewSequenceId(), pass.getRoundNo(), pass.getRevokedAt()))
            .toList();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = RuntimeException.class)
    public void removeRevokedForActivity(long id) {
        passes.delete(Wrappers.<ReviewPass>query().eq("unplanned_activity_id", id)
            .isNotNull("revoked_at"));
    }
}
