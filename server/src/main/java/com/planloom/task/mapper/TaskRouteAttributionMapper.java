package com.planloom.task.mapper;

import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/**
 * 读取里程碑移动影响的当前任务归属，保留既有执行历史。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskRouteAttributionMapper {
    /**
     * 读取与里程碑直接关联的任务归属。
     *
     * @param milestoneId 移动的里程碑
     * @return 受该里程碑归属影响的任务连接
     */
    @Select("""
        SELECT id, task_id, goal_id, phase_id, milestone_id, version
        FROM task_goal_link WHERE milestone_id = #{milestoneId} ORDER BY id
        """)
    List<Link> milestoneLinks(long milestoneId);

    /**
     * 读取根任务的全部目标归属。
     *
     * @param taskId 根任务标识
     * @return 任务的完整当前归属
     */
    @Select("""
        SELECT id, task_id, goal_id, phase_id, milestone_id, version
        FROM task_goal_link WHERE task_id = #{taskId} ORDER BY goal_id
        """)
    List<Link> taskLinks(long taskId);

    /**
     * 读取用于任务修订的版本。
     *
     * @param taskId 任务标识
     * @return 任务当前版本
     */
    @Select("SELECT version FROM task WHERE id = #{taskId}")
    long taskVersion(long taskId);

    /**
     * 更新当前归属的阶段并推进版本。
     *
     * @param id 归属标识
     * @param phaseId 里程碑移动后的阶段
     * @param now 变更时刻
     */
    @Update("UPDATE task_goal_link SET phase_id = #{phaseId}, updated_at = #{now}, version = version + 1 WHERE id = #{id}")
    void updateLink(@Param("id") long id, @Param("phaseId") Long phaseId, @Param("now") long now);

    /**
     * 更新时间戳和根任务的共享版本。
     *
     * @param id 任务标识
     * @param version 新版号
     * @param now 变更时刻
     */
    @Update("UPDATE task SET version = #{version}, updated_at = #{now} WHERE id = #{id}")
    void updateTaskVersion(@Param("id") long id, @Param("version") long version, @Param("now") long now);

    /**
     * 根任务的当前归属关系。
     *
     * @author silas
     * @since 2026-11-20
     */
    record Link(long id, long taskId, long goalId, Long phaseId, Long milestoneId, long version) {
    }
}
