package com.planloom.task.mapper;

import com.planloom.task.model.entity.TaskDependency;
import java.util.List;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskGraphMapper {
    @Select("SELECT id AS task_id, parent_id, phase_id FROM task ORDER BY id")
    List<TaskGraphRow> taskRows();

    @Select("SELECT * FROM task_dependency ORDER BY task_id, depends_on_task_id")
    List<TaskDependency> dependencies();

    @Insert("""
        INSERT INTO task_dependency (task_id, depends_on_task_id, unmet_reason, unmet_reason_at, created_at)
        VALUES (#{taskId}, #{dependsOnTaskId}, #{unmetReason}, #{unmetReasonAt}, #{createdAt})
        """)
    void insertDependency(TaskDependency dependency);

    @Delete("DELETE FROM task_dependency WHERE task_id = #{taskId}")
    void deleteDependencies(long taskId);

    record TaskGraphRow(long taskId, Long parentId, Long phaseId) {
    }
}
