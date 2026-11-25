package com.planloom.goal.model.vo;

import com.planloom.common.exception.PreviewRefVO;
import java.util.List;

/**
 * 目标永久删除后，共享任务仍保留的目标归属。
 *
 * @author silas
 * @since 2026-11-24
 */
public record SharedTaskAttributionVO(PreviewRefVO task, List<PreviewRefVO> remainingGoals) {
}
