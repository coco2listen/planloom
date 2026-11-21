package com.planloom.repetition.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.repetition.mapper.ReviewPassMapper;
import com.planloom.repetition.model.entity.ReviewPass;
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
public class ReviewPassDeletionService {
    private final ReviewPassMapper passes;

    /**
     * 供永久删除预览核对的达标标识和撤销状态。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record Pass(long id, long sequence, int round, Long revokedAt) {
    }

    /**
     * 读取以指定计划外活动承载的全部达标记录。
     *
     * @param id 计划外活动标识
     * @return 按标识排序的达标简要信息
     */
    public List<Pass> forActivity(long id) {
        return passes.selectList(Wrappers.<ReviewPass>lambdaQuery().eq(ReviewPass::getUnplannedActivityId, id)
            .orderByAsc(ReviewPass::getId)).stream().map(
                pass -> new Pass(pass.getId(), pass.getReviewSequenceId(), pass.getRoundNo(), pass.getRevokedAt()))
            .toList();
    }

    /**
     * 仅清除已撤销且仍归属同一承载活动的达标记录。
     *
     * @param id 计划外活动标识
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void removeRevokedForActivity(long id) {
        passes.delete(Wrappers.<ReviewPass>lambdaQuery().eq(ReviewPass::getUnplannedActivityId, id)
            .isNotNull(ReviewPass::getRevokedAt));
    }
}
