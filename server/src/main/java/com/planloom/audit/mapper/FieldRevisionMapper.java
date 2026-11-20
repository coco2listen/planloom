package com.planloom.audit.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.audit.model.entity.FieldRevision;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写实体业务字段的修订记录。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface FieldRevisionMapper extends BaseMapper<FieldRevision> {}
