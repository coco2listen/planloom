package com.planloom.pendingchange.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.common.exception.BusinessException;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Counts;
import com.planloom.pendingchange.mapper.PendingChangeMapper.Filter;
import com.planloom.pendingchange.model.dto.RejectPendingChangeDTO;
import com.planloom.pendingchange.model.enums.PendingChangeAction;
import com.planloom.pendingchange.model.enums.PendingChangeTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangePageVO;
import com.planloom.pendingchange.model.vo.PendingChangeVO;
import com.planloom.pendingchange.service.PendingChangeExecutor.Prepared;
import java.time.Instant;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 在同一 SQLite 事务内保存待确认变更、执行结果以及审计与幂等记录。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface PendingChangeService {
    /**
     * 保存业务模块已计算的提议，必要时原子取代当前提议。调用方负责请求幂等、基础版本与业务校验。
     *
     * @param proposal 新提议的主目标与提交信息
     * @param payload 已验证的类型化业务参数
     * @param prepared 同事务中计算的原始依据
     * @param now 本次操作时刻
     * @return 新建待确认变更
     * @throws BusinessException 主目标已有待确认变更且未指定正确的取代标识
     */
    public PendingChangeVO propose(Proposal proposal, Record payload, Prepared<?> prepared, Instant now);

    /**
     * 保存提议并返回记录该提议的操作标识。
     *
     * @param proposal 提议元数据与原始请求
     * @param payload 确认时使用的业务参数
     * @param prepared 按当前状态生成的影响和绑定
     * @param now 操作时间
     * @return 提议及操作回执
     */
    public Receipt<PendingChangeVO> proposeWithReceipt(Proposal proposal, Record payload, Prepared<?> prepared,
        Instant now);

    /**
     * 回读一条提议。
     *
     * @param id 提议标识
     * @param mcp 是否为 MCP 读取
     * @return 待确认变更及当前可执行动作
     */
    public PendingChangeVO get(long id, boolean mcp);

    /**
     * 读取目标详情页中的待确认变更。
     *
     * @param goalId 所属目标
     * @param mcp 是否为 MCP 读取
     * @return 目标及里程碑的全部待确认变更
     */
    public List<PendingChangeVO> forGoal(long goalId, boolean mcp);

    /**
     * 读取任务详情包含的待确认变更。
     *
     * @param taskId 任务标识
     * @param mcp 是否为 MCP 读取
     * @return 任务的待确认提议
     */
    public List<PendingChangeVO> forTask(long taskId, boolean mcp);

    /**
     * 读取审核列表，游标只限制当前页，不影响总数。
     *
     * @param filter 组合过滤条件
     * @param before 游标
     * @param limit 每页条目数
     * @param mcp 是否为 MCP 读取
     * @return 结果页
     * @throws BusinessException 游标无效
     */
    public PendingChangePageVO list(Filter filter, String before, int limit, boolean mcp);

    /**
     * 读取规则页中可审核的提议。
     *
     * @param mcp 是否为 MCP 读取
     * @return 规则及新规则的待确认提议
     */
    public List<PendingChangeVO> forRules(boolean mcp);

    /**
     * 统计应用导航显示的待确认数量。
     *
     * @return 按主目标分类统计的待确认数量
     */
    public Counts counts();

    /**
     * 执行确认、拒绝或重新校验，响应直接反映提交后的状态。
     *
     * @param id 提议标识
     * @param action 用户选择的审核动作
     * @param input 拒绝理由，其他动作不带请求体
     * @param key 幂等键
     * @return 审核操作结果
     * @throws BusinessException 提议不存在、已结束或暂不可执行
     */
    public PendingChangeVO review(long id, PendingChangeAction action, RejectPendingChangeDTO input,
        @Nullable String key);

    /**
     * 由业务入口提交的主目标与原请求信息。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record Proposal(PendingChangeType type, PendingChangeTargetType targetType, Long targetId,
        String aiNote, Long supersedesId, String operationName, @Nullable String key, Record request, long scope) {
    }

}
