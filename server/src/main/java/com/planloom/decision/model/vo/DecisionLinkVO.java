package com.planloom.decision.model.vo;

import com.planloom.decision.model.enums.LinkTargetType;

/**
 * 关联对象的类型、标识与当前名称。
 *
 * @author silas
 * @since 2026-11-20
 */
public record DecisionLinkVO(LinkTargetType type, String id, String name) {
}
