package com.planloom.repetition.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.repetition.model.entity.RepetitionSetting;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写规划空间的默认复习间隔设置。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface RepetitionSettingMapper extends BaseMapper<RepetitionSetting> {}
