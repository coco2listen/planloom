package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.PlanVersion;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 查询和持久化正式计划的计划层版本。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface PlanVersionMapper extends BaseMapper<PlanVersion> {
    /**
     * 按计划标识和版本号读取指定版本。
     *
     * @param plan 正式计划标识
     * @param number 计划版本号
     * @return 指定版本，不存在时为 {@code null}
     */
    public default PlanVersion version(long plan, int number) {
        return selectOne(Wrappers.<PlanVersion>query()
            .eq("day_plan_id", plan).eq("version_no", number));
    }

    /**
     * 读取一次写入产生的正式计划版本。
     *
     * @param plan 正式计划标识
     * @param operation 操作记录标识
     * @return 该操作产生的版本，无实际改动时为 {@code null}
     */
    public default PlanVersion versionForOperation(long plan, long operation) {
        return selectOne(Wrappers.<PlanVersion>query()
            .eq("day_plan_id", plan).eq("operation_id", operation));
    }

    /**
     * 按版本号倒序分页读取某个正式计划的版本行。
     *
     * @param plan 正式计划标识
     * @param before 计划版本号的排他上界，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 本页计划版本
     */
    @Select("""
        <script>
        SELECT id, day_plan_id, business_date, version_no, operation_id, created_at
        FROM plan_version
        WHERE day_plan_id = #{plan}
        <if test="before != null">AND version_no &lt; #{before}</if>
        ORDER BY version_no DESC
        LIMIT #{limit}
        </script>
        """)
    public List<PlanVersion> page(@Param("plan") long plan, @Param("before") Long before, @Param("limit") int limit);
}
