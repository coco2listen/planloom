package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.DraftRevision;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface DraftRevisionMapper extends BaseMapper<DraftRevision> {
    public default DraftRevision latest(long draft) {
        return selectPage(new Page<DraftRevision>(1, 1, false), Wrappers.<DraftRevision>query()
                .eq("draft_id", draft).orderByDesc("revision_no"))
                .getRecords().getFirst();
    }
}
