package com.planloom.common.exception;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

/**
 * 创建并包装 API 与请求过滤器共用的 RFC 9457 错误响应。
 *
 * @author silas
 * @since 2026-11-18
 */
public final class Problems {
    /** 错误响应使用的 RFC 9457 媒体类型。 */
    public static final MediaType PROBLEM_JSON = MediaType.APPLICATION_PROBLEM_JSON;

    private Problems() {}

    public static Problem of(HttpStatus status, ProblemCode code, String detail) {
        String title = switch (status) {
            case BAD_REQUEST -> "请求参数不合法";
            case UNAUTHORIZED -> "身份校验失败";
            case FORBIDDEN -> "请求被拒绝";
            case NOT_FOUND -> "未找到资源";
            case CONFLICT -> "请求发生冲突";
            case UNPROCESSABLE_CONTENT -> "无法处理请求";
            default -> "服务内部错误";
        };
        return of(status, code, detail, title);
    }

    static Problem of(HttpStatus status, ProblemCode code, String detail, String title) {
        URI type = URI.create("urn:planloom:problem:" + code.name().toLowerCase(Locale.ROOT).replace('_', '-'));
        return new Problem(type, title, status.value(), detail, code);
    }

    public static Problem validation(List<FieldError> errors) {
        Problem p = of(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "请求参数不合法");
        p.setFieldErrors(errors);
        return p;
    }

    public static ResponseEntity<Problem> response(Problem p) {
        return ResponseEntity.status(p.getStatus()).contentType(PROBLEM_JSON).body(p);
    }
}
