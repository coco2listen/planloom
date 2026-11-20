package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.PlanVersion;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PlanVersionMapper extends BaseMapper<PlanVersion> {
    default PlanVersion version(long plan, int number) {
        return selectOne(Wrappers.lambdaQuery(PlanVersion.class)
                .eq(PlanVersion::getDayPlanId, plan).eq(PlanVersion::getVersionNo, number));
    }

    default List<PlanVersion> page(long plan, Long before, int limit) {
        return selectPage(new Page<PlanVersion>(1, limit, false), Wrappers.lambdaQuery(PlanVersion.class)
                .eq(PlanVersion::getDayPlanId, plan).lt(before != null, PlanVersion::getVersionNo, before)
                .orderByDesc(PlanVersion::getVersionNo)).getRecords();
    }
}
