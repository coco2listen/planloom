package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.model.enums.TaskStatus;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 任务的持久化读写。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskMapper extends BaseMapper<Task> {
    @Select("""
        SELECT task.id AS task_id, phase.goal_id, phase.id AS phase_id
        FROM task JOIN phase ON phase.id = task.phase_id
        WHERE task.id IN (SELECT value FROM json_each(#{ids}))
        """)
    List<Assignment> assignments(String ids);

    @Select("""
        SELECT task.id AS task_id, phase.goal_id, phase.id AS phase_id
        FROM task JOIN phase ON phase.id = task.phase_id
        WHERE phase.goal_id IN (SELECT value FROM json_each(#{ids})) AND task.status = 'TODO'
        ORDER BY task.id
        """)
    List<Assignment> todoAssignments(String ids);

    record Assignment(long taskId, long goalId, long phaseId) {
    }

    @Select("SELECT id, name FROM task WHERE id = #{id}")
    TaskReferenceRow reference(long id);

    @Select("SELECT id, name FROM task WHERE parent_id = #{id} ORDER BY id")
    List<TaskReferenceRow> children(long id);

    @Select("""
        <script>
        SELECT id, name FROM task WHERE id IN
        <foreach collection="ids" item="id" open="(" separator="," close=")">#{id}</foreach>
        </script>
        """)
    List<TaskReferenceRow> names(@Param("ids") Set<Long> ids);

    /**
     * 读取当前对象，软删除后仍可用原始读取解析历史。
     *
     * @param id 对象标识
     * @return 未删除的对象，缺失或已删除时为空
     */
    default Task selectActiveById(long id) {
        return selectById(id);
    }

    /**
     * 从根任务沿父子关系读取各任务的根标识和祖先阻断状态。
     *
     * @return 一条任务对应一条层级记录
     */
    List<HierarchyRow> hierarchy();

    /**
     * 批量读取所选任务的直接前置。
     *
     * @param ids 任务标识 JSON 列表
     * @return 当前前置关系与实际状态
     */
    List<PlanPredecessorRow> planPredecessors(String ids);

    /**
     * 输入任务及其直接前置的读取行。
     *
     * @author silas
     * @since 2026-11-20
     */
    record PlanPredecessorRow(long taskId, long id, String name, TaskStatus status) {
    }

    /**
     * 任务的最近一次状态修订时刻。
     *
     * @author silas
     * @since 2026-11-20
     */
    record StatusChangeRow(long taskId, long occurredAt) {
    }

    /**
     * 统计带引用的任务是否都已存在。
     *
     * @param ids 任务标识 JSON 列表
     * @return 已存在的任务数
     */
    long countReferences(String ids);

    /**
     * 批量读取指定任务的后代，含本身。
     *
     * @param taskId 子树根标识
     * @return 子树中的任务
     */
    List<Task> subtree(long taskId);

    /**
     * 从指定任务的子任务向下读取尚未受中间祖先阻断的待办后代。
     *
     * @param taskId 任务标识
     * @return 按标识排序的待办后代
     */
    List<TaskReferenceRow> todoDescendantsWithoutBlockedBranch(long taskId);

    /**
     * 任务标识及当前名称。
     *
     * @author silas
     * @since 2026-12-03
     */
    record TaskReferenceRow(long id, String name) {
    }

    /**
     * 批量读取一项任务的全部直接前置与后续。
     *
     * @param taskId 任务标识
     * @param includeDeleted 是否包含受永久删除外键约束保护的软删除关系
     * @return 关系与当前目标状态
     */
    List<DependencyRow> related(@Param("taskId") long taskId, @Param("includeDeleted") boolean includeDeleted);

    /**
     * 读取指定任务当前持有的直接依赖边。
     *
     * @param taskId 任务标识
     * @return 按前置任务标识排序的依赖
     */
    List<TaskDependency> dependencies(long taskId);

    /**
     * 读取自身、父任务及所有祖先，由近及远。
     *
     * @param taskId 任务标识
     * @return 自身与全部祖先
     */
    List<Task> ancestors(long taskId);

    /**
     * 任务直接依赖关系的读取行。
     *
     * @author silas
     * @since 2026-11-20
     */
    record DependencyRow(long id, String name, TaskStatus status, boolean predecessor, String unmetReason,
        Long unmetReasonAt) {
    }

    /**
     * 任务所属根节点和祖先阻断状态。
     *
     * @author silas
     * @since 2026-11-20
     */
    record HierarchyRow(long taskId, long rootId, boolean blockedAncestor) {
    }

}
