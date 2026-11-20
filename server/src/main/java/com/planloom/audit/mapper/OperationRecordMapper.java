package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.OperationRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写业务操作的来源与发生时刻。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface OperationRecordMapper extends BaseMapper<OperationRecord> {}
