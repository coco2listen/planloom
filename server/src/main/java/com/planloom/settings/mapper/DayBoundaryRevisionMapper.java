package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.DayBoundaryRevision;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Update;

/**
 * 读写业务日期设置的修订水位。
 *
 * @author silas
 * @since 2026-12-04
 */
@Mapper
public interface DayBoundaryRevisionMapper extends BaseMapper<DayBoundaryRevision> {
    /**
     * 在确认更改设置的同一事务内推进修订水位。
     */
    @Update("UPDATE day_boundary_revision SET revision = revision + 1 WHERE id = 1")
    public void advance();
}
