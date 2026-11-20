package com.planloom.snapshot.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.planloom.snapshot.model.entity.SnapshotState;
import org.apache.ibatis.annotations.Mapper;

/**
 * 读写规划空间快照的运行状态。
 *
 * @author silas
 * @since 2026-11-20
 */
@Mapper
public interface SnapshotStateMapper extends BaseMapper<SnapshotState> {}
