package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.PlanVersion;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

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
     * 按版本号倒序分页读取某个正式计划的版本行。
     *
     * @param plan 正式计划标识
     * @param before 计划版本号的排他上界，{@code null} 表示从最新记录开始
     * @param limit 本页最多返回的记录数
     * @return 本页计划版本
     */
    public default List<PlanVersion> page(long plan, Long before, int limit) {
        return selectPage(new Page<PlanVersion>(1, limit, false), Wrappers.<PlanVersion>query()
                .eq("day_plan_id", plan).lt(before != null, "version_no", before)
                .orderByDesc("version_no")).getRecords();
    }
}
