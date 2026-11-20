package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.PlanVersion;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PlanVersionMapper extends BaseMapper<PlanVersion> {
    public default PlanVersion version(long plan, int number) {
        return selectOne(Wrappers.<PlanVersion>query()
                .eq("day_plan_id", plan).eq("version_no", number));
    }

    public default List<PlanVersion> page(long plan, Long before, int limit) {
        return selectPage(new Page<PlanVersion>(1, limit, false), Wrappers.<PlanVersion>query()
                .eq("day_plan_id", plan).lt(before != null, "version_no", before)
                .orderByDesc("version_no")).getRecords();
    }
}
