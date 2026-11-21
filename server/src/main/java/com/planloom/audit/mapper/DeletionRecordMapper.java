package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.DeletionRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * 保存永久删除的无内容元数据。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface DeletionRecordMapper extends BaseMapper<DeletionRecord> {}
