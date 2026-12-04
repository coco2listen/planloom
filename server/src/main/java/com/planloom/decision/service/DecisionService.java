package com.planloom.decision.service;

import com.planloom.audit.service.AuditService.Replay;
import com.planloom.decision.model.dto.CreateDecisionDTO;
import com.planloom.decision.model.dto.UpdateDecisionDTO;
import com.planloom.decision.model.enums.DecisionStatus;
import com.planloom.decision.model.enums.LinkTargetType;
import com.planloom.decision.model.vo.DecisionListVO;
import com.planloom.decision.model.vo.DecisionVO;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;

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
    public Replay<DecisionVO> create(CreateDecisionDTO input, @Nullable String key);

    /**
     * 按字段版本合并决策更新或读取幂等重放的当前结果。
     *
     * @param id 决策标识
     * @param input 要替换的字段
     * @param key 幂等键
     * @return 写入状态及当前决策
     */
    public Replay<DecisionVO> update(long id, UpdateDecisionDTO input, @Nullable String key);

    /**
     * 预览会因对象删除而解除关联的决策。
     *
     * @param type 待删除的对象类型
     * @param id 待删除的对象标识
     * @return 需要移除关联的决策标识
     */
    default List<Long> linkedDecisions(LinkTargetType type, long id) {
        DeletedTarget target = new DeletedTarget(type, id);
        return linkedDecisions(List.of(target)).getOrDefault(target, List.of());
    }

    /**
     * 按删除目标批量读取关联，组内按决策标识排序。
     *
     * @param targets 同时检查的对象
     * @return 有关联的对象及相应决策标识
     */
    Map<DeletedTarget, List<Long>> linkedDecisions(Collection<DeletedTarget> targets);

    /**
     * 解除决策关联并为受影响决策记录字段修订。
     *
     * @param type 待删除的对象类型
     * @param id 待删除的对象标识
     * @param operation 本次删除的审计操作
     * @param now 操作时刻
     */
    public void unlinkDeletedTarget(LinkTargetType type, long id, long operation, Instant now);

    /**
     * 在同一操作中解除多个对象的关联，每个决策只记录一次 links 修订。
     *
     * @param targets 同时删除的对象
     * @param operation 本次删除的审计操作
     * @param now 操作时刻
     */
    public void unlinkDeletedTargets(Set<DeletedTarget> targets, long operation, Instant now);

    /** 正在永久删除的决策关联目标。 */
    public record DeletedTarget(LinkTargetType type, long id) {
    }
}
