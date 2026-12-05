package com.planloom.common.result;

import com.fasterxml.jackson.annotation.JsonInclude;

public record Result<T>(ResultCode code, String message, @JsonInclude(JsonInclude.Include.ALWAYS) T data) {

    public static <T> Result<T> success(T data) {
        return new Result<>(ResultCode.SUCCESS, "操作成功", data);
    }

}
