package com.planloom.execution.model.vo;

/**
 * 当前规划空间中某个原执行请求的提交状态。
 *
 * @param committed 原请求是否已经提交
 * @author silas
 * @since 2026-11-26
 */
public record ExecutionWriteResultVO(boolean committed) {
}
