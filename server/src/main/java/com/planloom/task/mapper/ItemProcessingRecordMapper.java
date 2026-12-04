package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.ItemProcessingRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * 用户确认的一次条目处理及其实际任务和日期的持久化访问。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface ItemProcessingRecordMapper extends BaseMapper<ItemProcessingRecord> {}
