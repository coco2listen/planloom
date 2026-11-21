package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.QuickFeedback;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读取和保存快捷反馈。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface QuickFeedbackMapper extends BaseMapper<QuickFeedback> {}
