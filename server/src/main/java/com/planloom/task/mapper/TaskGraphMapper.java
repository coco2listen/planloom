package com.planloom.task.mapper;

import com.planloom.common.exception.GraphViolation.Kind;
import com.planloom.common.exception.GraphViolation.Relation;
import com.planloom.task.model.entity.TaskDependency;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 任务图的完整变更后校验与复合主键依赖写入。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface TaskGraphMapper {
    /**
     * 按同一份候选覆盖校验父子及依赖两张图。
     *
     * @param parents 父节点的候选覆盖 JSON
     * @param dependencies 候选依赖 JSON
     * @param replacedSources 全量替换依赖的源任务标识 JSON
     * @return 第一条违规路径，合法时为 null
     */
    ViolationRow findViolation(@Param("parents") String parents, @Param("dependencies") String dependencies,
        @Param("replacedSources") String replacedSources);

    /**
     * 写入校验通过的依赖边。
     *
     * @param dependency 依赖记录
     */
    void insertDependency(TaskDependency dependency);

    /**
     * 删除替换前的依赖边。
     *
     * @param taskId 依赖源任务
     */
    void deleteDependencies(long taskId);

    /**
     * 从递归 CTE 得到的图违规。
     *
     * @author silas
     * @since 2026-11-20
     */
    record ViolationRow(Relation relation, Kind kind, String path) {
    }
}
