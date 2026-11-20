package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.planloom.dayplan.model.entity.PlanVersion;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PlanVersionMapper extends BaseMapper<PlanVersion> {
    default List<PlanVersion> versions(long plan) {
        return selectList(Wrappers.lambdaQuery(PlanVersion.class)
                .eq(PlanVersion::getDayPlanId, plan).orderByAsc(PlanVersion::getVersionNo));
    }
}
