package com.planloom.dayplan.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayplan.model.entity.DraftRevisionItem;
import org.apache.ibatis.annotations.Mapper;

/**
 * 持久化草稿每次修订的计划项快照。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DraftRevisionItemMapper extends BaseMapper<DraftRevisionItem> {
}
