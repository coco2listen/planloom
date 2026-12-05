package com.planloom.dayplan.model.vo;

import java.util.List;

public record TaskRefVO(String taskId, String name, List<String> goalPath) {
}
