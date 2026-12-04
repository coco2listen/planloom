package com.planloom.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.task.model.entity.CollectionItem;
import org.apache.ibatis.annotations.Mapper;

/**
 * 条目集合中可单独跟踪的内容的持久化访问。
 *
 * @author silas
 * @since 2026-12-03
 */
@Mapper
public interface CollectionItemMapper extends BaseMapper<CollectionItem> {}
