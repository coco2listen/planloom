package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.planloom.dayplan.model.entity.DraftRevision;
import org.apache.ibatis.annotations.Mapper;

/**
 * 查询和持久化草稿修订及其容量数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DraftRevisionMapper extends BaseMapper<DraftRevision> {
    /**
     * 读取草稿修订号最大的修订。
     *
     * @param draft 草稿标识
     * @return 最近一次草稿修订
     * @throws java.util.NoSuchElementException 该草稿没有任何修订时
     */
    public default DraftRevision latest(long draft) {
        return selectPage(new Page<DraftRevision>(1, 1, false), Wrappers.<DraftRevision>query()
                .eq("draft_id", draft).orderByDesc("revision_no"))
                .getRecords().getFirst();
    }
}
