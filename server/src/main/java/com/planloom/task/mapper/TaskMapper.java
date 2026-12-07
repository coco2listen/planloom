package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.Task;
import com.planloom.task.model.entity.TaskDependency;
import com.planloom.task.model.enums.TaskEnums.TaskStatus;
import java.util.List;
import java.util.Set;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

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

    default Task selectActiveById(long id) {
        return selectById(id);
    }

    List<HierarchyRow> hierarchy();

    List<PlanPredecessorRow> planPredecessors(String ids);

    record PlanPredecessorRow(long taskId, long id, String name, TaskStatus status) {
    }

    record StatusChangeRow(long taskId, long occurredAt) {
    }

    long countReferences(String ids);

    List<Task> subtree(long taskId);

    record TaskReferenceRow(long id, String name) {
    }

    List<DependencyRow> related(long taskId);

    List<TaskDependency> dependencies(long taskId);

    List<Task> ancestors(long taskId);

    record DependencyRow(long id, String name, TaskStatus status, boolean predecessor, String unmetReason,
        Long unmetReasonAt) {
    }

    record HierarchyRow(long taskId, long rootId, boolean blockedAncestor) {
    }

}
