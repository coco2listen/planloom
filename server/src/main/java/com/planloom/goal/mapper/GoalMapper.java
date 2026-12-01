package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.dto.GoalListQueryDTO;
import com.planloom.goal.model.entity.Goal;
import com.planloom.goal.model.entity.Milestone;
import com.planloom.goal.model.entity.Phase;
import com.planloom.goal.model.entity.PhasePrecedence;
import com.planloom.task.model.enums.TaskStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Stream;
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
     * 读取当前对象，软删除后仍可用原始读取解析历史。
     *
     * @param id 对象标识
     * @return 未删除的对象，缺失或已删除时为空
     */
    default Goal selectActiveById(long id) {
        Goal row = selectById(id);
        return row == null || row.deletedAt() != null ? null : row;
    }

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
     * @param removed 本批从已有图移除的边
     * @return 成环时以逗号分隔的路径，否则为 null
     */
    default String findPrecedenceCycle(long goalId, List<PhasePrecedence> added, List<PhasePrecedence> removed) {
        String edits = Stream.concat(
            added.stream().map(edge -> List.of(edge.predecessorPhaseId(), edge.successorPhaseId(), 0L)),
            removed.stream().map(edge -> List.of(edge.predecessorPhaseId(), edge.successorPhaseId(), 1L)))
            .toList().toString();
        return findEditedPrecedenceCycle(goalId, edits);
    }

    /**
     * 在现有阶段图上应用本批增删，再选出确定的环路径。
     *
     * @param goalId 目标标识
     * @param edits JSON 数组，每项为前序标识、后序标识和移除标记（0 为新增，1 为移除）
     * @return 成环路径，否则为 null
     */
    String findEditedPrecedenceCycle(@Param("goalId") long goalId, @Param("edits") String edits);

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
    default List<PhasePrecedence> precedences(long goalId) {
        return precedences(goalId, null);
    }

    /**
     * 读取与阶段直接相连的前后置关系。
     *
     * @param goalId 目标标识
     * @param phaseId 阶段标识，为空时查询整个目标
     * @return 阶段关系列表
     */
    List<PhasePrecedence> precedences(@Param("goalId") long goalId, @Param("phaseId") Long phaseId);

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
    default List<Milestone> milestones(long goalId) {
        return milestones(goalId, null);
    }

    /**
     * 按原有顺序读取阶段下的里程碑。
     *
     * @param goalId 目标标识
     * @param phaseId 阶段标识，为空时查询整个目标
     * @return 里程碑列表
     */
    List<Milestone> milestones(@Param("goalId") long goalId, @Param("phaseId") Long phaseId);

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
     * @param ids 目标标识 JSON 数组
     * @return 已完成及全部任务数
     */
    List<CountsRow> taskCounts(String ids);

    /**
     * 按目标聚合里程碑状态。
     *
     * @param ids 目标标识 JSON 数组
     * @return 已达成及全部里程碑数
     */
    List<CountsRow> milestoneCounts(String ids);

    /**
     * 按目标聚合累计与当月投入。
     *
     * @param ids 目标标识 JSON 数组
     * @param monthStart 当月起始业务日，含当日
     * @param nextMonth 下月起始业务日，不含当日
     * @return 目标投入时长
     */
    List<InvestmentRow> investment(@Param("ids") String ids, @Param("monthStart") LocalDate monthStart,
        @Param("nextMonth") LocalDate nextMonth);

    /**
     * 找出存在待确认变更的目标。
     *
     * @param ids 目标标识 JSON 数组
     * @return 存在待确认变更的目标标识
     */
    List<Long> pendingGoalIds(String ids);

    /**
     * 读取目标下各里程碑的任务数。
     *
     * @param goalId 目标标识
     * @param milestoneId 里程碑标识，为空时查询整个目标
     * @return 各里程碑对应的任务数
     */
    List<MilestoneTaskCount> milestoneTaskCounts(@Param("goalId") long goalId, @Param("milestoneId") Long milestoneId);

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
    record EvidenceTaskRow(long id, String name, TaskStatus status) {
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

}
