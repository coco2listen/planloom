package com.planloom.decision.model.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.planloom.decision.model.enums.DecisionStatus;

public record Decision(@TableId Long id, String question, String conclusion, DecisionStatus status,
    long createdAt, long updatedAt) {
}
