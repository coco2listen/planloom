package com.planloom.repetition.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.repetition.model.entity.ReviewSequence;
import org.apache.ibatis.annotations.Mapper;

/**
 * 复习序列持久化。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface ReviewSequenceMapper extends BaseMapper<ReviewSequence> {}
