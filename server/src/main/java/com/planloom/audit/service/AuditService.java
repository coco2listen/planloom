package com.planloom.audit.service;

import com.planloom.audit.model.entity.DeletionRecord;
import com.planloom.audit.model.enums.LastChange;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

/**
 * 记录业务操作和字段修订，并为写入提供幂等重放与预览依据。
 *
 * @author silas
 * @since 2026-11-20
 */
public interface AuditService {
    /** 标识本次成功的原始操作，重放时返回相同标识。 */
    String OPERATION_ID_HEADER = "Operation-Id";

    /**
     * 原始操作的回执和当前业务数据。
     *
     * @author silas
     * @since 2026-12-03
     */
    record Receipt<T>(long operationId, T body) {
    }

    /**
     * 业务写入结果，幂等重放保留原 HTTP 状态码并重新读取响应数据。
     *
     * @param <T> 业务响应的数据类型
     * @param status HTTP 状态码
     * @param body 响应数据
     * @param applied 是否为本次应用的业务变更
     * @author silas
     * @since 2026-11-20
     */
    public record Replay<T>(int status, T body, boolean applied) {
        public Replay(int status, T body) {
            this(status, body, true);
        }
    }

    /**
     * 重放时用于定位原操作及受影响资源的标识。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record ReplayRecord(String resourceType, long resourceId, long operationId) {
    }

    /**
     * 创建操作记录，将接口操作名转换为持久化的操作类型。
     *
     * @param operationId 接口操作标识
     * @param mcp 调用渠道是否为 MCP
     * @param now 操作发生时刻
     * @return 新操作记录的标识
     */
    public long operation(String operationId, boolean mcp, Instant now);

    /**
     * 记录由服务自身触发的操作。
     *
     * @param operationId 操作标识
     * @param now 操作发生时刻
     * @return 新操作记录的标识
     */
    public long systemOperation(String operationId, Instant now);

    /**
     * 校验幂等请求是否与原请求一致，并回读受影响资源生成响应。
     *
     * @param <T> 响应数据类型
     * @param key 客户端提交的旧幂等键，可为空
     * @param operationId 接口操作标识
     * @param mcp 调用渠道是否为 MCP
     * @param request 用于计算指纹的请求数据
     * @param scope 用于区分请求目标的附加范围，可为空
     * @param readBack 按原操作记录回读响应数据的函数
     * @return 原 HTTP 状态与回读结果，首次提交时为 {@code null}
     * @throws com.planloom.common.exception.BusinessException 幂等键已用于不同渠道或不同请求
     */
    public <T> Replay<T> replay(String key, String operationId, boolean mcp, Object request,
        Object scope, Function<ReplayRecord, T> readBack);

    /**
     * 在业务写入的同一事务内保存原响应状态及重复提交时所需的资源标识。
     *
     * @param key 客户端提交的旧幂等键，可为空
     * @param operationId 接口操作标识
     * @param mcp 调用渠道是否为 MCP
     * @param request 用于计算指纹的请求数据
     * @param scope 用于区分请求目标的附加范围，可为空
     * @param status 本次写入的 HTTP 状态码
     * @param resourceType 供重放回读的资源类型
     * @param resourceId 供重放回读的资源标识
     * @param recordId 已写入的操作记录标识
     * @param now 操作发生时刻
     */
    public void record(String key, String operationId, boolean mcp, Object request, Object scope,
        int status, String resourceType, long resourceId, long recordId, Instant now);

    /**
     * 在业务写入的同一事务内保存单个字段的前后值。
     *
     * @param operationId 对应的操作记录标识
     * @param entityType 被变更的实体类型
     * @param entityId 被变更的实体标识
     * @param version 变更后的实体版本
     * @param field 发生变化的业务字段名
     * @param before 变更前的值，可为空
     * @param after 变更后的值，可为空
     */
    public void revision(long operationId, String entityType, long entityId, long version,
        String field, Object before, Object after);

    /**
     * 以版本 0 记录有值的初始字段。
     *
     * @param operationId 对应的操作记录
     * @param entityType 实体类型
     * @param entityId 实体标识
     * @param field 字段名
     * @param value 初始值，可为空
     */
    public void initialRevision(long operationId, String entityType, long entityId, String field, Object value);

    /**
     * 从已提交的操作读取指定实体类型和字段的唯一修订。
     *
     * @param operation 操作标识
     * @param type 实体类型
     * @param field 字段名称
     * @return 操作留下的字段修订
     */
    public Optional<OperationRevision> operationRevision(long operation, String type, String field);

    /**
     * 支持幂等重放的历史修订。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record OperationRevision(long entityId, long entityVersion, String oldValue, String newValue) {
    }

    /**
     * 读取某个字段在基准版本之后最近一次修订的来源。
     *
     * @param entityType 实体类型
     * @param id 实体标识
     * @param field 业务字段名
     * @param baseVersion 请求据以编辑的实体版本
     * @return 最近的修订来源，字段未发生后续变更时为空
     */
    public Optional<LastChange> source(String entityType, long id, String field, long baseVersion);

    /**
     * 批量读取指定字段最后一次修订的来源。
     *
     * @param entityType 实体类型
     * @param ids 实体标识集合
     * @param field 业务字段名
     * @return 按实体标识索引的最近修订来源
     */
    public Map<Long, LastChange> latestFieldSources(String entityType, Collection<Long> ids, String field);

    /**
     * 批量读取操作来源。
     *
     * @param ids 操作记录标识集合
     * @return 按操作记录标识索引的变更来源，仅包含查得的记录
     */
    public Map<Long, LastChange> sources(Set<Long> ids);

    /**
     * 读取已存在操作记录的来源。
     *
     * @param operationId 已存在的操作记录标识
     * @return 发生时刻、渠道与客户端标签
     */
    public LastChange source(long operationId);

    /**
     * 将操作与影响预览的事实生成稳定的依据，供提交时重新计算并比较。
     *
     * @param operationId 接口操作标识
     * @param facts 影响本次预览的事实
     * @return 带版本前缀的预览依据
     */
    public String previewBasis(String operationId, Object facts);

    /**
     * 对照同一写事务重新计算的依据，校验客户端的预览依据。
     *
     * @param current 当前依据
     * @param supplied 客户端提交的依据
     * @param message 预览过期时的业务提示
     * @throws com.planloom.common.exception.BusinessException 依据不同时
     */
    public void requireCurrentPreview(String current, String supplied, String message);

    /**
     * 清除被删对象自身的修订并留下无内容元数据。
     *
     * @param operation 操作标识
     * @param type 资源类型
     * @param id 资源标识
     * @param goalId 所属目标，若无所属目标则为空
     * @param now 当前时刻
     */
    public void recordDeletion(long operation, String type, long id, Long goalId, Instant now);

    /**
     * 保留删除执行事实影响的业务日，同一操作与业务日只记一次。
     *
     * @param operation 删除操作标识
     * @param date 受影响的业务日期
     */
    public void recordExecutionDeletionDay(long operation, LocalDate date);

    /**
     * 查指定执行对象的最新永久删除，按该操作记录的受影响业务日期匹配。
     *
     * @param type 实体类型
     * @param id 实体标识
     * @param field 删除的字段，空值表示整行删除
     * @param operationAffectedBusinessDate 已记录的操作受影响业务日期
     * @return 删除元数据，无对应证据时为空
     */
    public Optional<DeletionRecord> latestExecutionDeletion(String type, long id, String field,
        LocalDate operationAffectedBusinessDate);

    /**
     * 记录退出当前工作的对象并保留其已有修订。
     *
     * @param operation 操作标识
     * @param type 资源类型
     * @param id 资源标识
     * @param goalId 所属目标，若无所属目标则为空
     * @param now 当前时刻
     */
    public void recordSoftDeletion(long operation, String type, long id, Long goalId, Instant now);

    /**
     * 清理任务修订并保留无内容删除记录，标明删除时的父任务。
     *
     * @param operation 删除操作标识
     * @param id 子任务标识
     * @param parentId 删除时所属父任务
     * @param now 操作时刻
     */
    public void recordTaskDeletion(long operation, long id, Long parentId, Instant now);

    /**
     * 擦除字段修订，仅保留不含内容的删除元数据。
     *
     * @param operation 操作标识
     * @param type 资源类型
     * @param id 资源标识
     * @param field 已删除字段
     * @param now 当前时刻
     * @param relatedFields 连带清理的字段状态修订
     */
    public void recordFieldDeletion(long operation, String type, long id, String field, Instant now,
        String... relatedFields);

    /**
     * 通过缺失的修订版本找到晚于客户端版本的字段永久删除操作。 仅用于每次版本递增都会写字段修订、永久删除除外的实体。
     *
     * @param type 资源类型
     * @param id 资源标识
     * @param field 字段
     * @param baseVersion 客户端基准版本
     * @param currentVersion 当前实体版本
     * @return 字段永久删除的真实来源
     */
    public Optional<LastChange> fieldDeletionSource(String type, long id, String field, long baseVersion,
        long currentVersion);

    /**
     * 判断记录是否已永久删除。
     *
     * @param type 资源类型
     * @param id 资源标识
     * @return 是否有实体删除记录
     */
    public boolean deleted(String type, long id);

    /**
     * 读取对象曾以其名义保存的名称。
     *
     * @param type 对象类型
     * @param id 对象标识
     * @return 对象历史名称
     */
    public Set<String> previousNames(String type, long id);

}
