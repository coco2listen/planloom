package com.planloom.goal.mapper;

import com.planloom.common.exception.RefTargetType;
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
     * 逐表匹配当前记录或版本快照中的自由文本。
     *
     * @param source 列和字段均固定的文本来源
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 需要排除的标识 JSON 数组，无排除时为空
     * @return 匹配到的文本字段
     */
    List<TextMatch> currentText(@Param("source") ResidualTextSource source, @Param("names") String names,
        @Param("excluded") String excluded);

    /**
     * 匹配路线提议的用户输入名称、说明及条件正文。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @return 匹配到的提议输入
     */
    List<TextMatch> pendingRouteInputText(@Param("names") String names, @Param("excluded") String excluded);

    /**
     * 匹配已保留实体的用户文本修订。
     *
     * @param names 当前及曾用名称 JSON 数组
     * @param excluded 随本次删除清理的标识 JSON 数组
     * @param fields 允许保留的历史对象类型、字段对的 JSON 数组
     * @return 匹配到的文本字段
     */
    List<TextMatch> revisionText(@Param("names") String names, @Param("excluded") String excluded,
        @Param("fields") String fields);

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
