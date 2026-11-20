package com.planloom.schedule.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.schedule.model.entity.ActivityTag;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写活动标签，包括当前配置和历史记录所引用的停用标签。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ActivityTagMapper extends BaseMapper<ActivityTag> {}
