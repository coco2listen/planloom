package com.planloom.goal.mapper;

import com.planloom.common.exception.RefTargetType;
import com.planloom.goal.mapper.GoalMapper.HistoryRow;
import com.planloom.common.exception.PreviewRefVO;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 读取阶段与里程碑删除影响及受限的自由文本匹配，并清理目标内部结构。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface RouteDeletionMapper {
    /**
     * 按所属对象读取所有成果条件，包含已退役的条件。
     *
     * @param id 对象标识
     * @param phase 是否按阶段归属查询
     * @return 归属对象的成果条件
     */
    List<Condition> conditions(@Param("id") long id, @Param("phase") boolean phase);

    /**
     * 查找被有效与历史退出条件引用的里程碑。
     *
     * @param id 对象标识
     * @return 引用里程碑的退出条件
     */
    List<Condition> exitReferences(long id);

    /**
     * 读取曾经变更验收状态的操作。
     *
     * @param type 删除对象类型
     * @param id 对象标识
     * @return 关联的验收操作和时刻
     */
    List<History> acceptance(@Param("type") RefTargetType type, @Param("id") long id);

    /**
     * 删除被删除对象拥有的成果条件。
     *
     * @param ids 成果条件标识 JSON 数组
     */
    void deleteConditions(String ids);

    /**
     * 删除阶段本体。
     *
     * @param id 对象标识
     */
    void deletePhase(long id);

    /**
     * 删除里程碑本体。
     *
     * @param id 对象标识
     */
    void deleteMilestone(long id);

    /** 可清理或作为阻断项展示的条件。 */
    record Condition(long id, String content, long version) {
    }

    /** 验收引用及发生时刻。 */
    record History(long operationId, long occurredAt) {
    }

    /** 作为预览依据的命中字段。原值只在本次请求中处理。 */
    record TextMatch(String entityType, long entityId, long occurrenceId, String field, String content) {
    }

    /**
     * 按名称匹配GOAL的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> goalText(@Param("names") String names);

    /**
     * 按名称匹配PHASE的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> phaseText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 按名称匹配MILESTONE的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> milestoneText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 按名称匹配TASK的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> taskText(@Param("names") String names);

    /**
     * 按名称匹配DECISION的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> decisionText(@Param("names") String names);

    /**
     * 按名称匹配DRAFT_REVISION的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> draftRevisionText(@Param("names") String names);

    /**
     * 按名称匹配DRAFT_REVISION_ITEM的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> draftRevisionItemText(@Param("names") String names);

    /**
     * 匹配正式计划各版本的生活活动名称。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的活动名称
     */
    List<TextMatch> planVersionItemText(String names);

    /**
     * 匹配路线提议的用户输入名称、说明及条件正文。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的提议输入
     */
    List<TextMatch> pendingRouteInputText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 按名称匹配DRAFT_REVISION_UNSCHEDULED的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> draftRevisionUnscheduledText(@Param("names") String names);

    /**
     * 按名称匹配DRAFT的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> draftText(@Param("names") String names);

    /**
     * 按名称匹配PENDING_CHANGE的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> pendingChangeText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 按名称匹配RULE的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> ruleText(@Param("names") String names);

    /**
     * 按名称匹配PLAN_ITEM_EXECUTION的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> planItemExecutionText(@Param("names") String names);

    /**
     * 按名称匹配UNPLANNED_ACTIVITY的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> unplannedActivityText(@Param("names") String names);

    /**
     * 按名称匹配OUTCOME_CONDITION的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> outcomeConditionText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 按名称匹配OUTCOME_EVIDENCE的自由文本。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> outcomeEvidenceText(@Param("names") String names);

    /**
     * 匹配已保留实体的用户文本修订。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> revisionText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 读取目标内最近的永久删除事实。
     *
     * @param goalId 所属目标标识
     * @return 按操作时间和标识倒序的无内容删除事实
     */
    List<HistoryRow> recentDeletionHistory(long goalId);

    /**
     * 将路线预览中的同类型引用按标识解析。
     *
     * @param type 阶段、里程碑或成果条件
     * @param ids 标识 JSON 数组
     * @return 引用名称及永久删除标记
     */
    List<PreviewRefVO> previewReferences(@Param("type") RefTargetType type, @Param("ids") String ids);

    /**
     * 批量读取存在成果证明的对象，包含退役条件及撤回证明。
     *
     * @param phases 阶段标识 JSON 数组
     * @param milestones 里程碑标识 JSON 数组
     * @return 有证明的对象标识
     */
    List<Long> proved(@Param("phases") String phases, @Param("milestones") String milestones);

    /**
     * 批量读取被退出条件引用的里程碑。
     *
     * @param milestones 里程碑标识 JSON 数组
     * @return 被引用的里程碑标识
     */
    List<Long> exitReferenced(String milestones);

    /**
     * 批量读取有上下阶段关系或已接受成果的审计对象。
     *
     * @param phases 阶段标识 JSON 数组
     * @param milestones 里程碑标识 JSON 数组
     * @return 已有验收历史的对象标识
     */
    List<Long> accepted(@Param("phases") String phases, @Param("milestones") String milestones);

    /**
     * 批量读取有当前任务归属的阶段、里程碑。
     *
     * @param phases 阶段标识 JSON 数组
     * @param milestones 里程碑标识 JSON 数组
     * @return 引用当前阶段和里程碑的成对归属标识
     */
    List<TaskAttribution> attributed(@Param("phases") String phases, @Param("milestones") String milestones);

    /** 任务归属指向的阶段和里程碑。 */
    record TaskAttribution(Long phaseId, Long milestoneId) {
    }
}
