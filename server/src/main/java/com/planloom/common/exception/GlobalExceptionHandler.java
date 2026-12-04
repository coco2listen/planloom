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

/**
 * 将业务、请求绑定和持久化异常转换为统一的 RFC 9457 错误响应。
 *
 * @author silas
 * @since 2026-11-20
 */
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {
    /** SQLite 主结果码占扩展结果码的低八位。 */
    private static final int SQLITE_PRIMARY_CODE_MASK = 0xff;
    /** 数据库按业务日期检查执行段起始时的触发器错误。 */
    private static final String SEGMENT_OUTSIDE_BUSINESS_DAY = "(SEGMENT_OUTSIDE_BUSINESS_DAY)";
    /** 数据库拒绝写入已作废活动的执行段时的触发器错误。 */
    private static final String ACTIVITY_VOIDED = "(ACTIVITY_VOIDED)";
    /** 数据库拒绝重叠执行段时的触发器错误。 */
    private static final String SEGMENT_OVERLAP = "(SEGMENT_OVERLAP)";
    /** 数据库拒绝重复发布正式计划时的触发器错误。 */
    private static final String PLAN_ALREADY_PUBLISHED = "(PLAN_ALREADY_PUBLISHED)";
    /** 数据库拒绝同名启用活动标签时的唯一约束错误。 */
    private static final String ACTIVITY_TAG_NAME_CONSTRAINT = "(UNIQUE constraint failed: activity_tag.name)";

    /** 待确认变更的主目标唯一约束。 */
    private static final String PENDING_CHANGE_UNIQUE =
        "(UNIQUE constraint failed: pending_change.target_type, pending_change.target_id)";
    /** 任务归属区间在同一目标下不可重叠。 */
    private static final String ATTRIBUTION_PERIOD_OVERLAP = "(ATTRIBUTION_PERIOD_OVERLAP)";
    /** 历史归属更正的首尾日期有序约束。 */
    private static final String ATTRIBUTION_CORRECTION_DATE_RANGE = "(CHECK constraint failed: date_to >= date_from)";
    /** 阶段先后关系不可自指。 */
    private static final String PHASE_SELF_EDGE =
        "(CHECK constraint failed: predecessor_phase_id <> successor_phase_id)";
    /** 任务依赖不可自指。 */
    private static final String TASK_DEPENDENCY_SELF_EDGE = "(CHECK constraint failed: task_id <> depends_on_task_id)";
    /** 任务父子关系不可自指。 */
    private static final String TASK_PARENT_SELF_EDGE =
        "(CHECK constraint failed: parent_id IS NULL OR parent_id <> id)";
    /** 决策依赖不可自指。 */
    private static final String DECISION_SELF_EDGE = "(CHECK constraint failed: decision_id <> depends_on_decision_id)";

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

    /**
     * 将不存在的控制器路由或资源映射为统一的 404 错误。
     *
     * @return 未找到操作的错误响应
     */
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

    /**
     * 沿异常链查找业务异常及可识别的 SQLite 错误，其余错误返回通用详情。
     *
     * @param e 未由专门处理器接管的异常
     * @param request 当前 HTTP 请求，用于记录匹配的路由模板
     * @return 与识别到的原因匹配的错误响应
     */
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
        // 只记录路由模板和代码位置，排除异常消息、请求值和数据库内容。
        StackTraceElement[] stack = root.getStackTrace();
        log.error("业务请求失败，方法={}，路由={}，异常={}，根原因={}，位置={}",
            request.getMethod(), request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE),
            e.getClass().getSimpleName(), root.getClass().getSimpleName(), stack.length == 0 ? null : stack[0]);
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
        if (message.endsWith(PENDING_CHANGE_UNIQUE)) {
            return conflict(ProblemCode.PENDING_CHANGE_EXISTS);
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
