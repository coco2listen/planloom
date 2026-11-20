package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.Draft;
import java.util.List;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DraftMapper extends BaseMapper<Draft> {
    public default Draft active(String date) {
        return selectOne(Wrappers.<Draft>query()
                .eq("business_date", date).eq("status", "ACTIVE"));
    }

    public default List<Draft> page(String date, String status, Long before, int limit) {
        return selectPage(new Page<Draft>(1, limit, false), Wrappers.<Draft>query()
                .eq("business_date", date).eq(status != null, "status", status)
                .lt(before != null, "id", before).orderByDesc("id")).getRecords();
    }

    public default int count(String date, String status) {
        return Math.toIntExact(selectCount(Wrappers.<Draft>query()
                .eq("business_date", date).eq(status != null, "status", status)));
    }
}
