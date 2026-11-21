package com.planloom.audit.mapper;

import com.planloom.audit.model.enums.HistoryOperationType;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.common.exception.RefTargetType;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 批量查出历史操作页、字段和引用，过滤范围由已验证的对象类型决定。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface EntityHistoryMapper {
    /**
     * 按目标批量读取阶段或里程碑标识。
     * 
     * @param table 白名单表
     * @param id 对象标识
     * @return 按条件匹配的结果
     */
    public List<Long> goalChildren(@Param("table") ReferenceTable table, @Param("id") long id);

    /**
     * 读取目标所属阶段或里程碑的全部成果条件，含已移出条件。
     * 
     * @param phases 阶段标识
     * @param milestones 里程碑标识
     * @return 按条件匹配的结果
     */
    public List<Long> goalConditions(@Param("phases") List<Long> phases, @Param("milestones") List<Long> milestones);

    /**
     * 按条件批量读取成果证明标识。
     * 
     * @param conditions 成果条件标识
     * @return 按条件匹配的结果
     */
    public List<Long> goalEvidence(@Param("conditions") List<Long> conditions);

    /**
     * 按修订来源查出一页操作，使用发生时间和操作标识排序。
     * 
     * @param scope 对象范围
     * @param fields 公开字段名
     * @param parent 任务历史中的父任务标识序列化值
     * @param operations 操作标识或类型的范围
     * @param before 游标
     * @param limit 读取上限
     * @return 按条件匹配的结果
     */
    public List<OperationRow> revisionOperations(@Param("scope") List<ScopeEntry> scope,
        @Param("fields") List<String> fields, @Param("parent") String parent,
        @Param("operations") List<String> operations, @Param("before") Cursor before,
        @Param("limit") int limit);

    /**
     * 按修订来源统计去重操作数。
     * 
     * @param scope 对象范围
     * @param fields 公开字段名
     * @param parent 任务历史中的父任务标识序列化值
     * @param operations 操作标识或类型的范围
     * @return 按条件匹配的结果
     */
    public long revisionTotal(@Param("scope") List<ScopeEntry> scope, @Param("fields") List<String> fields,
        @Param("parent") String parent, @Param("operations") List<String> operations);

    /**
     * 读取实际更改规则正文或范围的最新操作，不受历史游标和页大小限制。
     *
     * @param id 规则标识
     * @param operations 公开的操作类型
     * @return 当前内容版本的操作标识，未产生内容修订时为空
     */
    public Long ruleContentOperation(@Param("id") long id, @Param("operations") List<String> operations);

    /**
     * 对当前页批量展开同一范围内的公开修订。
     * 
     * @param scope 对象范围
     * @param parent 任务历史中的父任务标识序列化值
     * @param operations 操作标识或类型的范围
     * @param fields 公开字段名
     * @return 按条件匹配的结果
     */
    public List<RevisionRow> revisions(@Param("scope") List<ScopeEntry> scope, @Param("parent") String parent,
        @Param("operations") List<Long> operations, @Param("fields") List<String> fields);

    /**
     * 按目标范围读取原始提议操作。
     * 
     * @param scope 对象范围
     * @param operations 操作标识或类型的范围
     * @param before 游标
     * @param limit 读取上限
     * @return 按条件匹配的结果
     */
    public List<OperationRow> proposalOperations(@Param("scope") List<ScopeEntry> scope,
        @Param("operations") List<String> operations, @Param("before") Cursor before, @Param("limit") int limit);

    /**
     * 统计当前对象范围内的原始提议数。
     * 
     * @param scope 对象范围
     * @param operations 操作标识或类型的范围
     * @return 按条件匹配的结果
     */
    public long proposalTotal(@Param("scope") List<ScopeEntry> scope, @Param("operations") List<String> operations);

    /**
     * 批量读取原始提议及当前处理状态。
     * 
     * @param operations 操作标识或类型的范围
     * @return 按条件匹配的结果
     */
    public List<ProposalRow> proposals(@Param("operations") List<Long> operations);

    /**
     * 批量读取已执行操作所对应的提议。
     * 
     * @param operations 操作标识或类型的范围
     * @return 按条件匹配的结果
     */
    public List<ProposalRow> appliedSources(@Param("operations") List<Long> operations);

    /**
     * 分页读取所属对象的永久删除事实。
     * 
     * @param type 所有者类型
     * @param id 对象标识
     * @param before 游标
     * @param limit 读取上限
     * @return 按条件匹配的结果
     */
    public List<OperationRow> deletionOperations(@Param("type") RefTargetType type, @Param("id") long id,
        @Param("before") Cursor before, @Param("limit") int limit);

    /**
     * 统计所属对象的永久删除操作数。
     * 
     * @param type 所有者类型
     * @param id 对象标识
     * @return 按条件匹配的结果
     */
    public long deletionTotal(@Param("type") RefTargetType type, @Param("id") long id);

    /**
     * 批量读取当前页所属永久删除的元数据。
     * 
     * @param type 所有者类型
     * @param id 对象标识
     * @param operations 操作标识或类型的范围
     * @return 按条件匹配的结果
     */
    public List<DeletionRow> ownedDeletions(@Param("type") RefTargetType type, @Param("id") long id,
        @Param("operations") List<Long> operations);

    /**
     * 读取任务历次复习序列的标识，包括已作废序列。
     *
     * @param task 任务标识
     * @return 复习序列标识
     */
    public List<Long> reviewSequences(@Param("task") long task);

    /**
     * 分页读取确认与撤销达标的原始操作。
     *
     * @param sequences 复习序列标识
     * @param before 分页游标
     * @param limit 读取上限
     * @return 按时间和标识降序的操作
     */
    public List<OperationRow> reviewPassOperations(@Param("sequences") List<Long> sequences,
        @Param("before") Cursor before, @Param("limit") int limit);

    /**
     * 统计达标确认与撤销的唯一操作。
     *
     * @param sequences 复习序列标识
     * @return 操作总数
     */
    public long reviewPassTotal(@Param("sequences") List<Long> sequences);

    /**
     * 批量展开已在当前页上的达标事实。
     *
     * @param sequences 复习序列标识
     * @param operations 当前页的操作标识
     * @return 确认或撤销操作出现在当前页的达标事实
     */
    public List<ReviewPassRow> reviewPasses(@Param("sequences") List<Long> sequences,
        @Param("operations") List<Long> operations);

    /**
     * 按任务或更正发生时的目标关系分页。
     *
     * @param type 任务或目标引用类型
     * @param id 任务或目标标识
     * @param before 分页游标
     * @param limit 读取上限
     * @return 按时间和标识降序的更正操作
     */
    public List<OperationRow> correctionOperations(@Param("type") RefTargetType type, @Param("id") long id,
        @Param("before") Cursor before, @Param("limit") int limit);

    /**
     * 统计相关的历史归属更正操作。
     *
     * @param type 任务或目标引用类型
     * @param id 任务或目标标识
     * @return 更正操作总数
     */
    public long correctionTotal(@Param("type") RefTargetType type, @Param("id") long id);

    /**
     * 批量展开已在当前页上的更正事实。
     *
     * @param operations 当前页的操作标识
     * @return 历史归属更正事实
     */
    public List<CorrectionRow> corrections(@Param("operations") List<Long> operations);

    /**
     * 批量核实指定引用的整行删除及字段清除事实。
     * 
     * @param scope 对象范围
     * @return 按条件匹配的结果
     */
    public List<DeletionRow> deletions(@Param("scope") List<ScopeEntry> scope);

    /**
     * 根据白名单表按标识批量查名称。
     * 
     * @param table 白名单表
     * @param ids 引用对象标识
     * @return 按条件匹配的结果
     */
    public List<NameRow> names(@Param("table") ReferenceTable table, @Param("ids") List<Long> ids);

    /**
     * 根据当前页引用的证明标识批读有效载荷。
     * 
     * @param ids 引用对象标识
     * @return 按条件匹配的结果
     */
    public List<EvidenceRow> evidence(@Param("ids") List<Long> ids);

    /**
     * 仅由 Java 枚举控制的数据库标识符。
     *
     * @author silas
     * @since 2026-11-21
     */
    public enum ReferenceTable {
        /** 目标。 */
        GOAL("goal", "name"),
        /** 阶段。 */
        PHASE("phase", "name"),
        /** 里程碑。 */
        MILESTONE("milestone", "name"),
        /** 成果条件。 */
        OUTCOME_CONDITION("outcome_condition", "content"),
        /** 成果证明引用不重复显示证明正文。 */
        OUTCOME_EVIDENCE("outcome_evidence", "NULL"),
        /** 任务。 */
        TASK("task", "name"),
        /** 规则可能在变更历史前没有标题。 */
        RULE("rule", "NULL"),
        /** 决策。 */
        DECISION("decision", "question"),
        /** 活动标签。 */
        ACTIVITY_TAG("activity_tag", "name"),
        /** 复习序列。 */
        REVIEW_SEQUENCE("review_sequence", "NULL"),
        /** 作息例外。 */
        SCHEDULE_EXCEPTION("schedule_exception", "business_date"),
        /** 作息设置。 */
        SCHEDULE_SETTING("schedule_setting", "NULL"),
        /** 复习设置。 */
        REPETITION_SETTING("repetition_setting", "NULL"),
        /** 计划项。 */
        PLAN_ITEM("plan_item", "NULL"),
        /** 计划外活动。 */
        UNPLANNED_ACTIVITY("unplanned_activity", "name");

        private final String tableName;
        private final String nameColumn;

        ReferenceTable(String tableName, String nameColumn) {
            this.tableName = tableName;
            this.nameColumn = nameColumn;
        }

        public String getTableName() {
            return tableName;
        }

        public String getNameColumn() {
            return nameColumn;
        }
    }

    /**
     * 查询范围的一类对象。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record ScopeEntry(RefTargetType type, List<Long> ids) {
    }

    /**
     * 同一业务时刻的操作标识用于排出稳定顺序。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record Cursor(long occurredAt, long id) {
    }

    /**
     * 真实操作元数据。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record OperationRow(long id, long occurredAt, OperationChannel channel, String clientLabel,
        HistoryOperationType operationType) {
    }

    /**
     * 历史页上一条类型化字段的存储修订。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record RevisionRow(long operationId, RefTargetType entityType, long entityId, String field,
        String oldValue, String newValue) {
    }

    /**
     * 提议状态与真实提议来源。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record ProposalRow(long operationId, long id, RefTargetType targetType, long targetId,
        PendingChangeType changeType, PendingChangeStatus status, Long resolvedAt, long proposedAt,
        OperationChannel proposedChannel, String proposedClientLabel) {
    }

    /**
     * 历史内容清除或永久删除的元数据。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record DeletionRow(long operationId, RefTargetType entityType, long entityId, String field) {
    }

    /** 一条达标及其可选撤销所用的操作、业务日期和承载记录。 */
    public record ReviewPassRow(long operationId, Long revokedOperationId, long reviewSequenceId,
        int roundNo, LocalDate completionBusinessDate, Long planItemId, Long unplannedActivityId) {
    }

    /** 历史归属更正与其发生时的关系。 */
    public record CorrectionRow(long operationId, long taskId, LocalDate dateFrom, LocalDate dateTo,
        long fromGoalId, Long toGoalId) {
    }

    /**
     * 白名单引用的当前显示名称。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record NameRow(long id, String name) {
    }

    /**
     * 成果证明的历史业务事实。
     *
     * @author silas
     * @since 2026-11-21
     */
    public record EvidenceRow(long id, String content, String linkUrl, String localPath, Long taskId) {
    }
}
