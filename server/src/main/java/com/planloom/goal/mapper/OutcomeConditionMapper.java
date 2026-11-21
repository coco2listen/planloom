package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.OutcomeCondition;
import org.apache.ibatis.annotations.Mapper;

/**
 * 按标识及单表条件读取成果条件。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface OutcomeConditionMapper extends BaseMapper<OutcomeCondition> {}
