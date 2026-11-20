package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.IdempotencyRecord;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface IdempotencyRecordMapper extends BaseMapper<IdempotencyRecord> {}
