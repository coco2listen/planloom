package com.planloom.settings.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/**
 * 读写业务日期设置的修订水位。
 *
 * @author silas
 * @since 2026-12-04
 */
@Mapper
public interface DayBoundaryRevisionMapper {
    /**
     * 读取当前修订水位。
     *
     * @return 单调递增的修订号
     */
    @Select("SELECT revision FROM day_boundary_revision WHERE id = 1")
    public long current();

    /**
     * 在确认更改设置的同一事务内推进修订水位。
     */
    @Update("UPDATE day_boundary_revision SET revision = revision + 1 WHERE id = 1")
    public void advance();
}
