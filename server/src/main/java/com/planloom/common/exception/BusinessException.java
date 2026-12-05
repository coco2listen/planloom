package com.planloom.common.exception;

import java.io.Serial;
import java.util.function.Consumer;
import org.springframework.http.HttpStatus;

public class BusinessException extends RuntimeException {
    @Serial
    private static final long serialVersionUID = 1L;

    private final HttpStatus status;
    private final ProblemCode code;
    private final String title;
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
