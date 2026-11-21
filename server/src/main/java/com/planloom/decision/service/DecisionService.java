package com.planloom.decision.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.decision.model.dto.CreateDecisionDTO;
import com.planloom.decision.model.dto.UpdateDecisionDTO;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionListVO;
import com.planloom.decision.model.vo.DecisionVO;
import java.util.List;

/**
 * 使用正式决策入口读写规划结论、关联对象和决策依赖。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface DecisionService {
    /**
     * 读取可筛选、按状态分组的当前决策。
     *
     * @param statuses 可选的状态过滤
     * @param type 可选的关联对象类型
     * @param id 可选的关联对象标识，与类型一起提供
     * @return 按状态分组排序的决策及计数
     */
    public DecisionListVO list(List<DecisionStatus> statuses, LinkTargetType type, Long id);

    /**
     * 创建决策或读取幂等重放的当前结果。
     *
     * @param input 要保存的决策
     * @param key 幂等键
     * @return 写入状态及当前决策
     */
    public Replay<DecisionVO> create(CreateDecisionDTO input, String key);

    /**
     * 按字段版本合并决策更新或读取幂等重放的当前结果。
     *
     * @param id 决策标识
     * @param input 要替换的字段
     * @param key 幂等键
     * @return 写入状态及当前决策
     */
    public Replay<DecisionVO> update(long id, UpdateDecisionDTO input, String key);
}
