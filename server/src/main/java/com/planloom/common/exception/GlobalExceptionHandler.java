package com.planloom.common.exception;

import java.sql.SQLException;
import java.util.List;
import org.sqlite.SQLiteErrorCode;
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

/**
 * 将业务、请求绑定和持久化异常转换为统一的 RFC 9457 错误响应。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestControllerAdvice
public class GlobalExceptionHandler {
    /** SQLite 主结果码占扩展结果码的低八位。 */
    private static final int SQLITE_PRIMARY_CODE_MASK = 0xff;
    /** 数据库按业务日期检查执行段起始时的触发器错误。 */
    private static final String SEGMENT_OUTSIDE_BUSINESS_DAY = "(SEGMENT_OUTSIDE_BUSINESS_DAY)";
    /** 数据库拒绝写入已作废活动的执行段时的触发器错误。 */
    private static final String ACTIVITY_VOIDED = "(ACTIVITY_VOIDED)";
    /** 数据库拒绝重叠执行段时的触发器错误。 */
    private static final String SEGMENT_OVERLAP = "(SEGMENT_OVERLAP)";
    /** 数据库拒绝同名启用活动标签时的唯一约束错误。 */
    private static final String ACTIVITY_TAG_NAME_CONSTRAINT = "(UNIQUE constraint failed: activity_tag.name)";

    /**
     * 直接返回业务异常携带的状态与错误详情。
     *
     * @param e 业务操作抛出的异常
     * @return 带真实 HTTP 状态的错误响应
     */
    @ExceptionHandler(BusinessException.class)
    ResponseEntity<Problem> business(BusinessException e) {
        return Problems.response(e.problem());
    }

    /**
     * 将请求体的字段校验失败转换为字段错误列表。
     *
     * @param e 请求体参数的校验异常
     * @return 带字段错误详情的校验失败响应
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Problem> invalid(MethodArgumentNotValidException e) {
        List<FieldError> errors = e.getBindingResult().getFieldErrors().stream()
            .map(fe -> new FieldError(fe.getField(), "字段不合法")).toList();
        return Problems.response(Problems.validation(errors));
    }

    /**
     * 区分未知字段、禁止的 null 和其他 JSON 解析失败。
     *
     * @param e 无法读取 HTTP 请求体的异常
     * @return 字段校验失败或请求体格式错误的响应
     */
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

    /**
     * 处理请求头缺失、参数类型不符或方法参数校验失败。
     *
     * @param e 参数绑定或校验异常
     * @return 带可定位字段名的校验失败响应
     */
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

    /**
     * 将不存在的控制器路由或资源映射为统一的 404 错误。
     *
     * @return 未找到操作的错误响应
     */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    ResponseEntity<Problem> missingRoute() {
        return Problems.response(Problems.of(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到该操作"));
    }

    /**
     * 沿异常链查找业务异常及可识别的 SQLite 错误，其余错误返回通用详情。
     *
     * @param e 未由专门处理器接管的异常
     * @return 与识别到的原因匹配的错误响应
     */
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
        org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class).error("业务请求失败，异常类型={}",
            e.getClass().getSimpleName());
        return Problems.response(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "服务内部错误"));
    }

    private static Problem sqlite(SQLException error) {
        int baseCode = error.getErrorCode() & SQLITE_PRIMARY_CODE_MASK;
        if (baseCode == SQLiteErrorCode.SQLITE_BUSY.code || baseCode == SQLiteErrorCode.SQLITE_LOCKED.code) {
            return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "数据库繁忙，请刷新后重试");
        }
        if (baseCode != SQLiteErrorCode.SQLITE_CONSTRAINT.code || error.getMessage() == null) {
            return null;
        }
        String message = error.getMessage();
        if (message.endsWith(SEGMENT_OUTSIDE_BUSINESS_DAY)) {
            return Problems.of(
                HttpStatus.UNPROCESSABLE_CONTENT,
                ProblemCode.START_OUTSIDE_BUSINESS_DATE,
                "开始时间不在该业务日期内");
        }
        if (message.endsWith(ACTIVITY_VOIDED)) {
            return conflict(ProblemCode.RECORD_VOIDED);
        }
        if (message.endsWith(SEGMENT_OVERLAP)) {
            Problem problem = conflict(ProblemCode.SEGMENT_OVERLAP);
            problem.setSegmentConflicts(List.of());
            return problem;
        }
        if (message.endsWith(ACTIVITY_TAG_NAME_CONSTRAINT)) {
            return conflict(ProblemCode.ACTIVITY_TAG_NAME_TAKEN);
        }
        for (ProblemCode code : List.of(ProblemCode.PLAN_ALREADY_PUBLISHED, ProblemCode.DAY_REVIEW_ALREADY_CONFIRMED)) {
            if (message.endsWith("(" + code.name() + ")")) {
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
