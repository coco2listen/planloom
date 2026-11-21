package com.planloom.execution.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.execution.model.entity.Disposition;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读取和维护承载记录的处置意愿。
 *
 * @author silas
 * @since 2026-11-21
 */
@Mapper
public interface DispositionMapper extends BaseMapper<Disposition> {}
