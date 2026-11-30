package com.planloom.pendingchange.service;

import com.planloom.common.exception.BusinessException;
import com.planloom.pendingchange.model.enums.PendingChangeBlockReason;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import com.planloom.pendingchange.model.vo.PendingChangePreviewVO;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;

/**
 * 业务模块提供的待确认变更计算和执行入口。
 *
 * @param <P> 已保存的业务参数类型
 * @param <V> 原始预览类型
 * @author silas
 * @since 2026-11-20
 */
public interface PendingChangeExecutor<P, V extends PendingChangePreviewVO> {
    /**
     * 声明负责的变更类型。
     *
     * @return 本执行器对应的唯一提议类型
     */
    public PendingChangeType type();

    /**
     * 声明持久化参数的类型。
     *
     * @return 保存业务参数的具体类型
     */
    public Class<P> payloadType();

    /**
     * 声明持久化预览的类型。
     *
     * @return 保存原始预览的具体类型
     */
    public Class<V> previewType();

    /**
     * 在持有同一事务的前提下模拟完整变更，不写库。
     *
     * @param targetId 主目标标识，可空的新规则除外
     * @param payload 需要重算的业务参数
     * @param now 本次操作时刻
     * @return 实际影响及执行方案
     * @throws BusinessException 引用或业务状态已永久失效时
     */
    public Prepared<V> prepare(Long targetId, P payload, Instant now);

    /**
     * 按原始预览的业务依据重新计算已保存的提议。
     *
     * @param targetId 主目标标识
     * @param payload 本次执行的业务参数
     * @param now 操作时刻
     * @param pendingId 正在校验的提议标识
     * @param original 提议时保存的原始预览
     * @return 实际影响及执行方案
     */
    public default Prepared<V> prepareForReview(Long targetId, P payload, Instant now, long pendingId, V original) {
        return prepare(targetId, payload, now);
    }

    /**
     * 写入预览的结构化事实，将可变名称转为引用标识。
     *
     * @param preview 刚计算的预览
     * @return 用于持久化的预览
     */
    public default V store(V preview) {
        return preview;
    }

    /**
     * 批量读取同类型预览的当前显示内容。
     *
     * @param stored 提议时保存的结构化事实
     * @return 与输入等长、顺序一致的显示内容
     */
    public default List<V> displayAll(List<V> stored) {
        return stored;
    }

    /**
     * 批量计算仍在待确认状态的提议中可恢复的阻断原因。
     *
     * @param pending 当前目标状态及展示用预览
     * @return 按提议标识索引的阻断原因
     */
    public default Map<Long, PendingChangeBlockReason> displayBlocks(List<PendingDisplay<V>> pending) {
        return Map.of();
    }

    /**
     * 待确认提议的批量展示输入。
     *
     * @param <V> 预览类型
     * @author silas
     * @since 2026-11-29
     */
    public record PendingDisplay<V extends PendingChangePreviewVO>(long id, String goalStatus, V preview) {
    }

    /**
     * 当重新校验的依据发生变化时提供可展示原因。
     *
     * @param original 提议时保存的预览
     * @param current 确认时重算的预览
     * @return 用户可理解的失效原因
     */
    public default String invalidReason(V original, V current) {
        return "预览依据已发生变化，请重新提议";
    }

    /**
     * 包含绑定的直接写入对象版本及暂时阻断的业务计算结果。
     *
     * @param <V> 预览类型
     * @author silas
     * @since 2026-11-20
     */
    public record Prepared<V extends PendingChangePreviewVO>(V preview, SortedMap<String, Long> boundVersions,
        PendingChangeBlockReason blockReason, BusinessException blocker, Execution execution) {
    }

    /**
     * 按同一事务内刚重算出的方案执行，返回实际主目标标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    @FunctionalInterface
    public interface Execution {
        /**
         * 写入业务结果和修订。
         *
         * @param operation 审计操作标识
         * @return 主目标标识
         */
        public long apply(long operation);
    }
}
