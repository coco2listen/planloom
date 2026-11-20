package com.planloom.common.exception;

import java.io.Serial;
import java.util.function.Consumer;
import org.springframework.http.HttpStatus;

/**
 * 携带 HTTP 状态、业务错误码和类型化细节，可转换为统一的错误响应。
 *
 * @author silas
 * @since 2026-11-20
 */
public class BusinessException extends RuntimeException {
    /** 异常类型的 Java 序列化版本。 */
    @Serial
    private static final long serialVersionUID = 1L;

    private final HttpStatus status;
    private final ProblemCode code;
    private final String title;
    /** 仅在当前进程中延迟生成 HTTP 错误详情的回调。 */
    @SuppressWarnings("serial")
    private final Consumer<Problem> details;

    public BusinessException(HttpStatus status, ProblemCode code, String detail) {
        this(status, code, detail, problem -> {
        });
    }

    public BusinessException(HttpStatus status, ProblemCode code, String detail, Consumer<Problem> details) {
        this(status, code, detail, null, details);
    }

    private BusinessException(HttpStatus status, ProblemCode code, String detail, String title,
        Consumer<Problem> details) {
        super(detail);
        this.status = status;
        this.code = code;
        this.title = title;
        this.details = details;
    }

    /** 保留执行记录中原先走默认分支的 422 响应标题。 */
    public static BusinessException legacyUnprocessableContent(ProblemCode code, String detail) {
        return new BusinessException(HttpStatus.UNPROCESSABLE_CONTENT, code, detail, "服务内部错误", problem -> {
        });
    }

    public Problem problem() {
        Problem problem = title == null ? Problems.of(status, code, getMessage())
            : Problems.of(status, code, getMessage(), title);
        details.accept(problem);
        return problem;
    }
}
