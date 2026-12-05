package com.planloom.task.mapper;

import com.planloom.task.model.entity.TaskDependency;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface TaskGraphMapper {
    @Select("SELECT id AS task_id, parent_id FROM task ORDER BY id")
    List<ParentRow> parents();

    @Select("SELECT * FROM task_dependency ORDER BY task_id, depends_on_task_id")
    List<TaskDependency> dependencies();

    void insertDependency(TaskDependency dependency);

    void deleteDependencies(long taskId);

    record ParentRow(long taskId, Long parentId) {
    }
}
