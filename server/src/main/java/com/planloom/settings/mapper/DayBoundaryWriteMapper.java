package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.DayBoundaryWrite;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写业务日期设置的版本和保存结果。
 *
 * @author silas
 * @since 2026-11-23
 */
@Mapper
public interface DayBoundaryWriteMapper extends BaseMapper<DayBoundaryWrite> {}
