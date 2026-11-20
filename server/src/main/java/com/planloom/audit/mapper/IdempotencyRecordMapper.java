package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.IdempotencyRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * 按幂等键读写已完成写入的重放依据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface IdempotencyRecordMapper extends BaseMapper<IdempotencyRecord> {}
