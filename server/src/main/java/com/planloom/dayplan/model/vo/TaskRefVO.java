package com.planloom.dayplan.model.vo;

import java.util.List;

/**
 * 日计划项所关联任务的当前名称和归属。
 *
 * @author silas
 * @since 2026-11-20
 */
public record TaskRefVO(String taskId, String name, List<String> goalPath) {
}
