package com.planloom.common.exception;

import jakarta.validation.ConstraintViolationException;
import jakarta.validation.ElementKind;
import jakarta.servlet.http.HttpServletRequest;
import java.sql.SQLException;
import java.util.List;
import java.util.Objects;
import java.util.stream.StreamSupport;
import lombok.extern.slf4j.Slf4j;
import org.sqlite.SQLiteErrorCode;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.exc.InvalidNullException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {
    private static final int SQLITE_PRIMARY_CODE_MASK = 0xff;
    private static final String SEGMENT_OUTSIDE_BUSINESS_DAY = "(SEGMENT_OUTSIDE_BUSINESS_DAY)";
    private static final String ACTIVITY_VOIDED = "(ACTIVITY_VOIDED)";
    private static final String SEGMENT_OVERLAP = "(SEGMENT_OVERLAP)";
    private static final String PLAN_ALREADY_PUBLISHED = "(PLAN_ALREADY_PUBLISHED)";
    private static final String ACTIVITY_TAG_NAME_CONSTRAINT = "(UNIQUE constraint failed: activity_tag.name)";

    private static final String ATTRIBUTION_PERIOD_OVERLAP = "(ATTRIBUTION_PERIOD_OVERLAP)";
    private static final String ATTRIBUTION_CORRECTION_DATE_RANGE = "(CHECK constraint failed: date_to >= date_from)";
    private static final String PHASE_SELF_EDGE =
        "(CHECK constraint failed: predecessor_phase_id <> successor_phase_id)";
    private static final String TASK_DEPENDENCY_SELF_EDGE = "(CHECK constraint failed: task_id <> depends_on_task_id)";
    private static final String TASK_PARENT_SELF_EDGE =
        "(CHECK constraint failed: parent_id IS NULL OR parent_id <> id)";
    private static final String DECISION_SELF_EDGE = "(CHECK constraint failed: decision_id <> depends_on_decision_id)";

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
        if (e.getCause() instanceof UnrecognizedPropertyException u) {
            return Problems.response(Problems.validation(List.of(new FieldError(u.getPropertyName(), "不允许的字段"))));
        }
        if (e.getCause() instanceof InvalidNullException n) {
            return Problems.response(Problems.validation(List.of(new FieldError(path(n), "不允许为 null"))));
        }
        return Problems.response(Problems.of(HttpStatus.BAD_REQUEST, ProblemCode.MALFORMED_REQUEST, "请求体不是合法的 JSON"));
    }

    @ExceptionHandler({ServletRequestBindingException.class, HandlerMethodValidationException.class,
        MethodArgumentTypeMismatchException.class, ConstraintViolationException.class})
    ResponseEntity<Problem> invalidRequest(Exception e) {
        List<String> fields = switch (e) {
            case org.springframework.web.bind.MissingRequestHeaderException missing -> List.of(missing.getHeaderName());
            case MissingServletRequestParameterException missing -> List.of(missing.getParameterName());
            case MethodArgumentTypeMismatchException mismatch -> List.of(mismatch.getName());
            case HandlerMethodValidationException validation -> validation.getParameterValidationResults().stream()
                .map(result -> parameterName(result.getMethodParameter())).toList();
            case ConstraintViolationException validation -> validation.getConstraintViolations().stream()
                .flatMap(violation -> StreamSupport.stream(violation.getPropertyPath().spliterator(), false))
                .filter(node -> node.getKind() == ElementKind.PARAMETER).map(node -> node.getName())
                .filter(Objects::nonNull).toList();
            default -> List.of();
        };
        List<FieldError> errors = (fields.isEmpty() ? List.of("request") : fields).stream()
            .distinct().sorted().map(field -> new FieldError(field, "请求参数不合法")).toList();
        return Problems.response(Problems.validation(errors));
    }

    private static String parameterName(MethodParameter parameter) {
        RequestParam query = parameter.getParameterAnnotation(RequestParam.class);
        if (query != null && !query.name().isBlank()) {
            return query.name();
        }
        PathVariable path = parameter.getParameterAnnotation(PathVariable.class);
        if (path != null && !path.name().isBlank()) {
            return path.name();
        }
        RequestHeader header = parameter.getParameterAnnotation(RequestHeader.class);
        if (header != null && !header.name().isBlank()) {
            return header.name();
        }
        return Objects.requireNonNullElse(parameter.getParameterName(), "request");
    }

    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    ResponseEntity<Problem> missingRoute() {
        return Problems.response(Problems.of(HttpStatus.NOT_FOUND, ProblemCode.NOT_FOUND, "未找到该操作"));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<Problem> unsupportedMethod(HttpRequestMethodNotSupportedException e) {
        return ResponseEntity.status(e.getStatusCode()).headers(e.getHeaders()).contentType(Problems.PROBLEM_JSON)
            .body(Problems.of(HttpStatus.METHOD_NOT_ALLOWED, ProblemCode.METHOD_NOT_ALLOWED,
                "该操作不支持此 HTTP 方法", "HTTP 方法不受支持"));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<Problem> unsupportedMediaType(HttpMediaTypeNotSupportedException e) {
        return ResponseEntity.status(e.getStatusCode()).headers(e.getHeaders()).contentType(Problems.PROBLEM_JSON)
            .body(Problems.of(HttpStatus.UNSUPPORTED_MEDIA_TYPE, ProblemCode.UNSUPPORTED_MEDIA_TYPE,
                "该操作不支持此请求体的媒体类型", "媒体类型不受支持"));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Problem> unexpected(Exception e, HttpServletRequest request) {
        Throwable root = e;
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            root = cause;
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
        StackTraceElement[] stack = root.getStackTrace();
        log.error("业务请求失败，方法={}，路由={}，异常={}，根原因={}，位置={}",
            request.getMethod(), request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE),
            e.getClass().getSimpleName(), root.getClass().getSimpleName(), stack.length == 0 ? null : stack[0]);
        return Problems.response(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "服务内部错误"));
    }

    private static Problem sqlite(SQLException error) {
        int baseCode = error.getErrorCode() & SQLITE_PRIMARY_CODE_MASK;
        if (baseCode == SQLiteErrorCode.SQLITE_BUSY.code || baseCode == SQLiteErrorCode.SQLITE_LOCKED.code) {
            return Problems.of(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "数据库繁忙");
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
        if (message.endsWith(ATTRIBUTION_PERIOD_OVERLAP)
            || message.endsWith("(UNIQUE constraint failed: task_goal_period.task_id, task_goal_period.goal_id)")
            || message.endsWith("(CHECK constraint failed: valid_to_at IS NULL OR valid_to_at > valid_from_at)")
            || message.endsWith("(UNIQUE constraint failed: task_goal_link.task_id, task_goal_link.goal_id)")
            || message.endsWith("(CHECK constraint failed: to_goal_id IS NULL OR to_goal_id <> from_goal_id)")) {
            return Problems.of(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.ATTRIBUTION_INVALID, "任务归属区间或目标重复");
        }
        if (message.endsWith(ATTRIBUTION_CORRECTION_DATE_RANGE)) {
            return Problems.of(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.INVALID_TIME_RANGE, "归属更正的日期区间无效");
        }
        GraphViolation.Relation relation = graphCheck(message);
        if (relation != null) {
            Problem problem = Problems.of(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCode.GRAPH_INVALID, "图关系不能引用自身");
            problem.setGraphViolation(new GraphViolation(relation, GraphViolation.Kind.CYCLE, List.of()));
            return problem;
        }
        if (message.endsWith(PLAN_ALREADY_PUBLISHED)) {
            return conflict(ProblemCode.PLAN_ALREADY_PUBLISHED);
        }
        return null;
    }

    private static GraphViolation.Relation graphCheck(String message) {
        if (message.endsWith(PHASE_SELF_EDGE)) {
            return GraphViolation.Relation.PHASE_PRECEDENCE;
        }
        if (message.endsWith(TASK_DEPENDENCY_SELF_EDGE)) {
            return GraphViolation.Relation.TASK_DEPENDENCY;
        }
        if (message.endsWith(TASK_PARENT_SELF_EDGE)) {
            return GraphViolation.Relation.TASK_PARENT;
        }
        if (message.endsWith(DECISION_SELF_EDGE)) {
            return GraphViolation.Relation.DECISION_DEPENDENCY;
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
