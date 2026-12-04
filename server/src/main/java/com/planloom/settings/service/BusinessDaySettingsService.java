package com.planloom.settings.service;

import com.planloom.settings.model.dto.UpdateBusinessDaySettingsDTO;
import com.planloom.settings.model.vo.BusinessDaySettingsOutcomeVO;
import com.planloom.settings.model.vo.BusinessDaySettingsVO;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;

import org.jspecify.annotations.Nullable;

/**
 * 初始化、读取和变更业务日界与业务时区。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface BusinessDaySettingsService {
    /**
     * 在已有写事务中保存初始时区与日界，从包含初始化时刻的业务日开始生效。
     *
     * @param zone 初始业务时区
     * @param boundary 初始日界时刻
     * @param operationId 初始化操作记录的标识
     * @param now 初始化发生的实际时刻
     */
    public void initializeDefaults(ZoneId zone, LocalTime boundary, long operationId, Instant now);

    /**
     * 读取日界配置、当前和下一业务日区间以及当前渠道的操作权限。
     *
     * @param mcp 调用渠道是否为 MCP
     * @return 当前生效和最近保存的设置及编辑版本
     * @throws com.planloom.common.exception.BusinessException 缺少业务日期设置或业务日区间无效
     */
    public BusinessDaySettingsVO read(boolean mcp);

    /**
     * 用原幂等键和载荷核实已保存的业务日期改动。
     *
     * @param key 客户端提交的原幂等键
     * @param request 原写入载荷及依据版本
     * @return 原写入结果，原请求未提交时返回 null
     * @throws com.planloom.common.exception.BusinessException 幂等键属于其他请求
     */
    public BusinessDaySettingsOutcomeVO readUpdateResult(String key, UpdateBusinessDaySettingsDTO request);

    /**
     * 在写事务中校验版本及作息，保存或取消调整并记录幂等结果。
     *
     * @param key 客户端提交的幂等键
     * @param request 拟定设置及编辑所依据的版本
     * @return 本次保存或取消的原始结果
     * @throws com.planloom.common.exception.BusinessException 幂等键冲突、版本冲突或变更无法应用
     */
    public BusinessDaySettingsOutcomeVO update(@Nullable String key, UpdateBusinessDaySettingsDTO request);
}
