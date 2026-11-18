package com.planloom.common.exception;

import com.planloom.generated.model.FieldError;
import com.planloom.generated.model.Problem;
import com.planloom.generated.model.ProblemCode;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.exc.InvalidNullException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<Problem> business(BusinessException e) {
        Problem p = Problems.of(e.status(), e.code(), e.getMessage());
        if (e instanceof com.planloom.probe.VersionConflictException v) p.setVersionConflict(v.conflict());
        return Problems.response(p);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Problem> invalid(MethodArgumentNotValidException e) {
        List<FieldError> errors = e.getBindingResult().getFieldErrors().stream()
                .map(fe -> new FieldError(fe.getField(), "字段不合法")).toList();
        return Problems.response(Problems.validation(errors));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Problem> unreadable(HttpMessageNotReadableException e) {
        // 未知字段与不可清除字段收到 null 属于校验失败，其余 JSON 问题属于格式错误
        if (e.getCause() instanceof UnrecognizedPropertyException u) {
            return Problems.response(Problems.validation(List.of(new FieldError(u.getPropertyName(), "不允许的字段"))));
        }
        if (e.getCause() instanceof InvalidNullException n) {
            return Problems.response(Problems.validation(List.of(new FieldError(path(n), "不允许为 null"))));
        }
        return Problems.response(Problems.of(HttpStatus.BAD_REQUEST, ProblemCode.MALFORMED_REQUEST, "请求体不是合法的 JSON"));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Problem> unexpected(Exception e) {
        return Problems.response(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "服务内部错误"));
    }

    private static String path(DatabindException e) {
        return e.getPath().isEmpty() ? "" : String.valueOf(e.getPath().getLast().getPropertyName());
    }
}
