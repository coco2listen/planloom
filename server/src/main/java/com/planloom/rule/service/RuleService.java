package com.planloom.rule.service;

import com.planloom.audit.service.AuditService.Receipt;
import com.planloom.audit.service.AuditService;
import com.planloom.rule.model.dto.ChangeRuleScopeDTO;
import com.planloom.rule.model.dto.CreateRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDTO;
import com.planloom.rule.model.dto.EnableRuleDraftDTO;
import com.planloom.rule.model.dto.RuleMajorActionDTO;
import com.planloom.rule.model.dto.RuleScopeDraftDTO;
import com.planloom.rule.model.dto.UpdateRuleTextDTO;
import com.planloom.rule.model.vo.RuleListVO;
import com.planloom.rule.model.vo.RuleScopePreviewVO;
import com.planloom.rule.model.vo.RuleStatusPreviewVO;
import com.planloom.rule.model.vo.RuleVO;
import com.planloom.rule.model.vo.RuleWriteOutcomeVO;
import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 规则读取、编辑与 Web 直接操作及 MCP 提议的事务边界。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface RuleService {
    /**
     * 读取规则列表和待确认提议。
     *
     * @param date 规划业务日期，页面读取时为空
     * @param goals 用于匹配的目标标识
     * @param includeDisabled 页面是否显示停用规则
     * @param mcp 是否为 MCP 读取
     * @return 匹配规则、状态统计和提议
     */
    public RuleListVO list(LocalDate date, List<Long> goals, boolean includeDisabled, boolean mcp);

    /**
     * 创建规则或提交待确认提议。
     *
     * @param input 正文和适用范围
     * @param key 幂等键
     * @return 创建结果或待确认提议
     */
    public AuditService.Replay<RuleWriteOutcomeVO> create(CreateRuleDTO input, @Nullable String key);

    /**
     * 更新规则正文。
     *
     * @param id 规则标识
     * @param input 正文与编辑版本
     * @param key 幂等键
     * @param mcp 是否为 MCP 请求
     * @return 写入后的规则
     */
    public Receipt<RuleVO> update(long id, UpdateRuleTextDTO input, @Nullable String key, boolean mcp);

    /**
     * 预览规则适用范围。
     *
     * @param id 规则标识
     * @param input 新适用范围及版本
     * @return 变更前后的适用范围
     */
    public RuleScopePreviewVO previewScope(long id, RuleScopeDraftDTO input);

    /**
     * 预览停用规则。
     *
     * @param id 规则标识
     * @param version 规则版本
     * @return 停用后的影响及依据
     */
    public RuleStatusPreviewVO previewDisable(long id, long version);

    /**
     * 预览恢复规则。
     *
     * @param id 规则标识
     * @param input 规则版本及所选新目标
     * @return 恢复后的影响及依据
     */
    public RuleStatusPreviewVO previewEnable(long id, EnableRuleDraftDTO input);

    /**
     * 调整适用范围或提交提议。
     *
     * @param id 规则标识
     * @param input 请求版本和变更参数
     * @param key 幂等键
     * @param mcp 是否为 MCP 请求
     * @return 已写入的规则或待确认提议
     */
    public AuditService.Replay<RuleWriteOutcomeVO> scope(long id, ChangeRuleScopeDTO input, @Nullable String key,
        boolean mcp);

    /**
     * 停用规则或提交提议。
     *
     * @param id 规则标识
     * @param input 请求版本和变更参数
     * @param key 幂等键
     * @param mcp 是否为 MCP 请求
     * @return 已写入的规则或待确认提议
     */
    public AuditService.Replay<RuleWriteOutcomeVO> disable(long id, RuleMajorActionDTO input, @Nullable String key,
        boolean mcp);

    /**
     * 恢复规则或提交提议。
     *
     * @param id 规则标识
     * @param input 请求版本和变更参数
     * @param key 幂等键
     * @param mcp 是否为 MCP 请求
     * @return 已写入的规则或待确认提议
     */
    public AuditService.Replay<RuleWriteOutcomeVO> enable(long id, EnableRuleDTO input, @Nullable String key,
        boolean mcp);

}
