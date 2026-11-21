package com.planloom.goal.model.vo;

import java.util.List;

/**
 * 创建后的目标详情与分配的正式标识。
 *
 * @author silas
 * @since 2026-11-20
 */
public record GoalCreatedVO(GoalDetailVO goal, List<IdMappingVO> idMappings) {
}
