package com.planloom.common.exception;

import com.planloom.generated.model.FieldError;
import com.planloom.generated.model.Problem;
import com.planloom.generated.model.ProblemCode;
import java.sql.SQLException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.exc.InvalidNullException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    ResponseEntity<Problem> business(BusinessException e) {
        return Problems.response(e.problem());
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

    @ExceptionHandler({ServletRequestBindingException.class, HandlerMethodValidationException.class,
            MethodArgumentTypeMismatchException.class, jakarta.validation.ConstraintViolationException.class})
    ResponseEntity<Problem> invalidRequest(Exception e) {
        String field = switch (e) {
            case org.springframework.web.bind.MissingRequestHeaderException missing -> missing.getHeaderName();
            case MethodArgumentTypeMismatchException mismatch -> mismatch.getName();
            default -> "request";
        };
        return Problems.response(Problems.validation(List.of(new FieldError(field, "请求参数不合法"))));
    }

    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    ResponseEntity<Problem> missingRoute() {
        return Problems.response(Problems.of(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到该操作"));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Problem> unexpected(Exception e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof BusinessException business) {
                return Problems.response(business.problem());
            }
            if (cause instanceof SQLException sql) {
                Problem translated = sqlite(sql);
                if (translated != null) {
                    return Problems.response(translated);
                }
            }
        }
        org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class).error("业务请求失败，异常类型={}", e.getClass().getSimpleName());
        return Problems.response(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "服务内部错误"));
    }

    private static Problem sqlite(SQLException error) {
        int baseCode = error.getErrorCode() & 0xff;
        if (baseCode == 5 || baseCode == 6) {
            return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "数据库繁忙，请刷新后重试");
        }
        if (baseCode != 19 || error.getMessage() == null) {
            return null;
        }
        String message = error.getMessage();
        if (message.endsWith("(SEGMENT_OUTSIDE_BUSINESS_DAY)")) {
            return Problems.of(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    ProblemCode.START_OUTSIDE_BUSINESS_DATE,
                    "开始时间不在该业务日期内");
        }
        if (message.endsWith("(ACTIVITY_VOIDED)")) {
            return conflict(ProblemCode.RECORD_VOIDED);
        }
        if (message.endsWith("(SEGMENT_OVERLAP)")) {
            return conflict(ProblemCode.SEGMENT_OVERLAP).segmentConflicts(List.of());
        }
        if (message.endsWith("(UNIQUE constraint failed: activity_tag.name)")) {
            return conflict(ProblemCode.ACTIVITY_TAG_NAME_TAKEN);
        }
        for (ProblemCode code : List.of(ProblemCode.PLAN_ALREADY_PUBLISHED, ProblemCode.DAY_REVIEW_ALREADY_CONFIRMED)) {
            if (message.endsWith("(" + code.getValue() + ")")) {
                return conflict(code);
            }
        }
        return null;
    }

    private static Problem conflict(ProblemCode code) {
        return Problems.of(HttpStatus.CONFLICT, code, "数据库约束阻止了修改");
    }

    private static String path(DatabindException e) {
        return e.getPath().isEmpty() ? "" : String.valueOf(e.getPath().getLast().getPropertyName());
    }
}
