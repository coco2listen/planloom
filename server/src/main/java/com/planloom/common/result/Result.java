package com.planloom.common.result;

import com.fasterxml.jackson.annotation.JsonInclude;

/** 成功响应的唯一包装（ADR 0012）。data 为 null 时也必须输出（Result<Void> 与 Q29 的空单例）。 */
public record Result<T>(ResultCode code, String message, @JsonInclude(JsonInclude.Include.ALWAYS) T data) {

    public static <T> Result<T> success(T data) {
        return new Result<>(ResultCode.SUCCESS, "操作成功", data);
    }

    public static <T> Result<T> pending(T data) {
        return new Result<>(ResultCode.PENDING_CHANGE_CREATED, "已生成待确认变更", data);
    }
}
