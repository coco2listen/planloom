package com.planloom.common.exception;

import com.planloom.generated.model.Problem;
import com.planloom.generated.model.ProblemCode;
import java.util.function.Consumer;
import org.springframework.http.HttpStatus;

public class BusinessException extends RuntimeException {
    private final HttpStatus status;
    private final ProblemCode code;
    private final Consumer<Problem> details;

    public BusinessException(HttpStatus status, ProblemCode code, String detail) {
        this(status, code, detail, problem -> {});
    }

    public BusinessException(HttpStatus status, ProblemCode code, String detail, Consumer<Problem> details) {
        super(detail);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public Problem problem() {
        Problem problem = Problems.of(status, code, getMessage());
        details.accept(problem);
        return problem;
    }
}
