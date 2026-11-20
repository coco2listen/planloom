package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.Draft;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DraftMapper extends BaseMapper<Draft> {
    default Draft active(String date) {
        return selectOne(Wrappers.lambdaQuery(Draft.class)
                .eq(Draft::getBusinessDate, date).eq(Draft::getStatus, "ACTIVE"));
    }

    default List<Draft> page(String date, String status, Long before, int limit) {
        return selectPage(new Page<Draft>(1, limit, false), Wrappers.lambdaQuery(Draft.class)
                .eq(Draft::getBusinessDate, date).eq(status != null, Draft::getStatus, status)
                .lt(before != null, Draft::getId, before).orderByDesc(Draft::getId)).getRecords();
    }

    default int count(String date, String status) {
        return Math.toIntExact(selectCount(Wrappers.lambdaQuery(Draft.class)
                .eq(Draft::getBusinessDate, date).eq(status != null, Draft::getStatus, status)));
    }
}
