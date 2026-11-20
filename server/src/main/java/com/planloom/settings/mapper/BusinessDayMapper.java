package com.planloom.settings.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.settings.model.entity.BusinessDay;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写已固化的业务日期区间和发布标记。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface BusinessDayMapper extends BaseMapper<BusinessDay> {
}
