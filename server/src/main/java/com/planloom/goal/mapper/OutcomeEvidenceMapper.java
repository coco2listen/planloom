package com.planloom.goal.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.goal.model.entity.OutcomeEvidence;
import org.apache.ibatis.annotations.Mapper;

/**
 * 成果证明的写入及历史记录明细。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface OutcomeEvidenceMapper extends BaseMapper<OutcomeEvidence> {}
