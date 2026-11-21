package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.enums.OperationChannel;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.OutcomeCondition;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.pendingchange.model.enums.PendingChangeStatus;
import com.planloom.pendingchange.model.enums.PendingChangeType;
import java.time.LocalDate;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 目标路线写入、整图校验与批量聚合读取。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface GoalMapper extends BaseMapper<Goal> {
    /**
     * 保存目标。
     *
     * @param goal 目标记录
     */
    void insertGoal(Goal goal);

    /**
     * 保存阶段。
     *
     * @param phase 阶段记录
     */
    void insertPhase(Phase phase);

    /**
     * 保存里程碑。
     *
     * @param milestone 里程碑记录
     */
    void insertMilestone(Milestone milestone);

    /**
     * 保存成果条件。
     *
     * @param condition 成果条件记录
     */
    void insertCondition(OutcomeCondition condition);

    /**
     * 保存阶段先后关系。
     *
     * @param precedence 阶段先后关系
     */
    void insertPrecedence(PhasePrecedence precedence);

    /**
     * 检查加入候选关系后的完整阶段图。
     *
     * @param goalId 目标标识
     * @param added 候选阶段关系
     * @return 成环时以逗号分隔的路径，否则为 null
     */
    String findPrecedenceCycle(@Param("goalId") long goalId, @Param("added") List<PhasePrecedence> added);

    /**
     * 在拟提交的最终阶段图中查找环。
     *
     * @param edges 最终阶段关系
     * @return 成环路径，或者 null
     */
    String findFinalPrecedenceCycle(@Param("edges") List<PhasePrecedence> edges);

    /**
     * 移除一条阶段先后关系。
     *
     * @param edge 要移除的关系
     */
    void deletePrecedence(PhasePrecedence edge);

    /**
     * 更新里程碑阶段归属和版本。
     *
     * @param milestone 更新后的里程碑
     */
    void updateMilestonePhase(Milestone milestone);

    /**
     * 保存目标普通属性和版本。
     *
     * @param goal 字段更新后的目标
     */
    void updateGoalProperties(Goal goal);

    /**
     * 检查原修改是否包含会产生影响提示的字段。
     *
     * @param operationId 操作标识
     * @return 是否需要影响提示
     */
    boolean hasGoalImpact(long operationId);

    /**
     * 统计当前有效归属下的待办任务，包含继承归属。
     *
     * @param goalId 目标标识
     * @return 去重后的任务数量
     */
    long todoTaskCount(long goalId);

    /**
     * 写入阶段名称、说明与版本。
     *
     * @param phase 字段更新后的阶段
     */
    void updatePhaseInfo(Phase phase);

    /**
     * 修改阶段状态、完成时间及确认跳过时间。
     *
     * @param phase 修改后的阶段
     */
    void updatePhaseStatus(Phase phase);

    /**
     * 读取目标最近的非生命周期版本。暂停或恢复不会使阶段切换提议失效。
     *
     * @param id 目标标识
     * @return 最近的非生命周期版本
     */
    default long switchBasisVersion(long id) {
        return switchBasisVersions(List.of(id)).stream().findFirst().map(SwitchBasis::version).orElse(0L);
    }

    /**
     * 批量读取阶段切换绑定的目标版本。
     *
     * @param ids 目标标识集合
     * @return 排除状态和归档后的最新字段版本
     */
    List<SwitchBasis> switchBasisVersions(List<Long> ids);

    /** 阶段切换判断中的目标版本。 */
    record SwitchBasis(long id, long version) {
    }

    /**
     * 读取受路线编辑影响的非取消任务标识，包含继承归属的子任务。
     *
     * @param goalId 目标标识
     * @param phaseIds 受影响的阶段
     * @param milestoneIds 受影响的里程碑
     * @return 有序去重的任务标识
     */
    List<Long> affectedRouteTasks(@Param("goalId") long goalId, @Param("phaseIds") List<Long> phaseIds,
        @Param("milestoneIds") List<Long> milestoneIds);

    /**
     * 写入目标路线的新版号与更新时间。
     *
     * @param id 目标标识
     * @param version 新版号
     * @param now 更新时间
     */
    void updateRouteVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    /**
     * 读取目标下的阶段。
     *
     * @param goalId 目标标识
     * @return 排序后的阶段
     */
    List<Phase> phases(long goalId);

    /**
     * 读取目标内的阶段先后关系。
     *
     * @param goalId 目标标识
     * @return 阶段关系列表
     */
    List<PhasePrecedence> precedences(long goalId);

    /**
     * 写入里程碑属性与版本。
     *
     * @param milestone 字段更新后的里程碑
     */
    void updateMilestoneInfo(Milestone milestone);

    /**
     * 停用已替换的条件并保留历史内容。
     *
     * @param id 成果条件标识
     * @param now 停用时间
     */
    void retireCondition(@Param("id") long id, @Param("now") long now);

    /**
     * 检查资源是否已永久删除。
     *
     * @param type 资源类型
     * @param id 资源标识
     * @return 是否有永久删除记录
     */
    boolean deleted(@Param("type") String type, @Param("id") long id);

    /**
     * 读取目标下的里程碑。
     *
     * @param goalId 目标标识
     * @return 里程碑列表
     */
    List<Milestone> milestones(long goalId);

    /**
     * 批量读取阶段与里程碑对应的成果条件。
     *
     * @param phaseIds 阶段标识
     * @param milestoneIds 里程碑标识
     * @return 成果条件及当前证明
     */
    List<ConditionRow> conditions(@Param("phaseIds") List<Long> phaseIds,
        @Param("milestoneIds") List<Long> milestoneIds);

    /**
     * 读取单条成果条件，包括已退役的条件。
     *
     * @param id 成果条件标识
     * @return 指定成果条件及其当前证明
     */
    ConditionRow outcomeCondition(long id);

    /**
     * 批量读取退出条件引用的里程碑。
     *
     * @param ids 里程碑标识
     * @return 对应的里程碑
     */
    List<Milestone> evidenceMilestones(List<Long> ids);

    /**
     * 读取任务撤销完成前需要重新检查的证明。
     *
     * @param taskId 关联任务标识
     * @return 当前证明
     */
    List<EvidenceReferenceRow> currentEvidenceForTask(long taskId);

    /**
     * 记录从成果证明写入产生的条件版本。
     *
     * @param id 成果条件标识
     * @param version 成果条件的新版本
     * @param now 更新时间
     */
    void updateConditionEvidenceVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    /**
     * 按审计操作顺序比较证据写入与里程碑最后一次达成的时间。
     *
     * @param milestoneIds 当前已达成的里程碑标识
     * @return 达成后写入过证明的里程碑标识
     */
    List<Long> milestonesWithEvidenceEditsAfterAchievement(List<Long> milestoneIds);

    /**
     * 批量读取成果证明所关联的任务。
     *
     * @param ids 任务标识
     * @return 任务名称及状态
     */
    List<EvidenceTaskRow> evidenceTasks(List<Long> ids);

    /**
     * 按目标聚合任务状态。
     *
     * @param ids 目标标识
     * @return 已完成及全部任务数
     */
    List<CountsRow> taskCounts(List<Long> ids);

    /**
     * 按目标聚合里程碑状态。
     *
     * @param ids 目标标识
     * @return 已达成及全部里程碑数
     */
    List<CountsRow> milestoneCounts(List<Long> ids);

    /**
     * 按目标聚合累计与当月投入。
     *
     * @param ids 目标标识
     * @param monthStart 当月起始业务日，含当日
     * @param nextMonth 下月起始业务日，不含当日
     * @return 目标投入时长
     */
    List<InvestmentRow> investment(@Param("ids") List<Long> ids, @Param("monthStart") LocalDate monthStart,
        @Param("nextMonth") LocalDate nextMonth);

    /**
     * 找出存在待确认变更的目标。
     *
     * @param ids 目标标识
     * @return 存在待确认变更的目标标识
     */
    List<Long> pendingGoalIds(List<Long> ids);

    /**
     * 读取目标下各里程碑的任务数。
     *
     * @param goalId 目标标识
     * @return 各里程碑对应的任务数
     */
    List<MilestoneTaskCount> milestoneTaskCounts(long goalId);

    /**
     * 读取符合结构化筛选条件的目标。
     *
     * @param filters 结构化筛选条件
     * @param today 当前业务日
     * @param dueEnd 近期到期窗口末日
     * @return 匹配的目标
     */
    List<Goal> list(@Param("filters") GoalListQueryDTO filters, @Param("today") LocalDate today,
        @Param("dueEnd") LocalDate dueEnd);

    /**
     * 读取目标最新状态修订时间。
     *
     * @param goalId 目标标识
     * @return 时间戳，缺失时为 null
     */
    Long statusChangedAt(long goalId);

    /**
     * 更新目标的状态、归档标记和版本。
     *
     * @param id 目标标识
     * @param status 当前状态
     * @param archivedAt 归档时间
     * @param version 新版本
     * @param time 更新时间
     */
    void updateGoalLifecycle(@Param("id") long id, @Param("status") Goal.Status status,
        @Param("archivedAt") Long archivedAt, @Param("version") long version, @Param("time") long time);

    /**
     * 更新里程碑的状态和版本。
     *
     * @param id 里程碑标识
     * @param status 新状态
     * @param achievedAt 达成时间
     * @param version 新版本
     * @param time 更新时间
     */
    void updateMilestoneLifecycle(@Param("id") long id, @Param("status") Milestone.Status status,
        @Param("achievedAt") Long achievedAt, @Param("version") long version, @Param("time") long time);

    /**
     * 读取目标近期审计记录。
     *
     * @param goalId 目标标识
     * @param phaseIds 当前所属阶段标识
     * @param milestoneIds 当前所属里程碑标识
     * @param conditionIds 成果条件标识
     * @return 近期操作及相关字段修订
     */
    List<HistoryRow> recentRevisionHistory(@Param("goalId") long goalId, @Param("phaseIds") List<Long> phaseIds,
        @Param("milestoneIds") List<Long> milestoneIds, @Param("conditionIds") List<Long> conditionIds);

    /**
     * 按发生时刻与操作标识读取目标及里程碑的近期提议。
     *
     * @param goalId 目标标识
     * @param milestoneIds 当前所属里程碑
     * @return 最近两条提议操作
     */
    List<HistoryRow> recentProposalHistory(@Param("goalId") long goalId,
        @Param("milestoneIds") List<Long> milestoneIds);

    /**
     * 还原近期已执行操作的提议来源。
     *
     * @param goalId 目标标识
     * @param milestoneIds 当前所属里程碑
     * @param operationIds 近期已执行操作
     * @return 通过确认提议执行的操作及提议来源
     */
    List<AppliedSource> recentAppliedSources(@Param("goalId") long goalId,
        @Param("milestoneIds") List<Long> milestoneIds, @Param("operationIds") List<Long> operationIds);

    /** 已执行操作的提议来源。 */
    record AppliedSource(long operationId, long pendingId, PendingChangeType changeType, long proposedAt,
        OperationChannel proposedChannel, String proposedLabel) {
    }

    /**
     * 读取创建操作所记录的标识映射。
     *
     * @param operationId 审计操作标识
     * @return JSON 格式的映射
     */
    String creationMappings(long operationId);

    /**
     * 合并后的目标进度、投入与待确认状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record GoalStatsRow(long goalId, long tasksDone, long tasksTotal, long milestonesDone, long milestonesTotal,
        Long totalInvestment, Long monthInvestment, boolean pending) {
    }

    /**
     * 单个目标的已完成数与总数。
     *
     * @author silas
     * @since 2026-11-20
     */
    record CountsRow(long goalId, long done, long total) {
    }

    /**
     * 单个目标的总投入与月度投入。
     *
     * @author silas
     * @since 2026-11-20
     */
    record InvestmentRow(long goalId, Long total, Long month) {
    }

    /**
     * 成果证明关联的任务及其状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record EvidenceTaskRow(long id, String name, String status) {
    }

    /**
     * 单个里程碑关联的任务数。
     *
     * @author silas
     * @since 2026-11-20
     */
    record MilestoneTaskCount(long milestoneId, long count) {
    }

    /**
     * 成果条件及其当前成果证明。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ConditionRow(long id, Long milestoneId, Long phaseId, String content, Long referencedMilestoneId,
        long version, Long evidenceId, String evidenceContent, String linkUrl, String localPath, Long taskId,
        Long recordedAt, Long evidenceChangedAt, Long retiredAt) {
    }

    /** 任务撤销完成前当前有效证明的内容与标识。 */
    record EvidenceReferenceRow(long conditionId, String content, long evidenceId) {
    }

    /**
     * 目标及其下属阶段、里程碑的近期操作与字段修订。
     *
     * @author silas
     * @since 2026-11-20
     */
    record HistoryRow(long operationId, long occurredAt, OperationChannel channel, String clientLabel,
        String operationType, String entityType, long entityId, String field, String oldValue, String newValue,
        Long pendingId, PendingChangeType changeType, PendingChangeStatus proposalStatus, Long resolvedAt,
        Long proposedAt, OperationChannel proposedChannel, String proposedLabel) {
        /** @return 同一修订及关联提议的来源 */
        public HistoryRow withSource(AppliedSource source) {
            return source == null ? this : new HistoryRow(operationId, occurredAt, channel, clientLabel,
                operationType, entityType, entityId, field, oldValue, newValue, source.pendingId(),
                source.changeType(), null, null, source.proposedAt(), source.proposedChannel(), source.proposedLabel());
        }
    }
}
