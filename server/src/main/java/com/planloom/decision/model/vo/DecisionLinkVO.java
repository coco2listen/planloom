package com.planloom.decision.model.vo;

import com.planloom.decision.model.enums.LinkTargetType;

public record DecisionLinkVO(LinkTargetType type, String id, String name) {
}
