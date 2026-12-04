package com.planloom.goal.service;

import com.planloom.common.model.dto.VersionedActionDTO;
import com.planloom.goal.model.dto.RecordEvidenceDTO;
import com.planloom.goal.model.vo.MilestoneVO;
import com.planloom.goal.model.vo.OutcomeConditionVO;

/**
 * 成果证明写入和里程碑验收。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface OutcomeEvidenceService {
    /**
     * 记录或替换条件的当前证明。
     *
     * @param conditionId 成果条件标识
     * @param input 版本及证明内容
     * @return 更新后的成果条件
     */
    public OutcomeConditionVO record(long conditionId, RecordEvidenceDTO input);

    /**
     * 撤回当前证明并保留历史记录。
     *
     * @param conditionId 成果条件标识
     * @param input 成果条件版本
     * @return 更新后的成果条件
     */
    public OutcomeConditionVO withdraw(long conditionId, VersionedActionDTO input);

    /**
     * 确认里程碑达成或纠正前次达成。
     *
     * @param milestoneId 里程碑标识
     * @param input 里程碑版本
     * @param undo 是否纠正达成
     * @return 更新后的里程碑
     */
    public MilestoneVO achievement(long milestoneId, VersionedActionDTO input, boolean undo);
}
