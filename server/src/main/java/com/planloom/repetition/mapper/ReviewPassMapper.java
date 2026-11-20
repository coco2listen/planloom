package com.planloom.repetition.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.repetition.model.entity.ReviewPass;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写复习达标事实，供业务日期设置查询既有引用。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ReviewPassMapper extends BaseMapper<ReviewPass> {
}
