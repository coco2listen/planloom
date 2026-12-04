package com.planloom.dayreview.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.dayreview.model.entity.DayReviewConfirmation;
import org.apache.ibatis.annotations.Mapper;

/**
 * 旧版复盘确认的只读历史。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface DayReviewMapper extends BaseMapper<DayReviewConfirmation> {
}
