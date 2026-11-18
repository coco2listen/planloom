package com.planloom.common.exception;

import com.planloom.generated.model.ProblemCode;
import org.springframework.http.HttpStatus;

public class BusinessException extends RuntimeException {
    private final HttpStatus status;
    private final ProblemCode code;

    public BusinessException(HttpStatus status, ProblemCode code, String detail) {
        super(detail);
        this.status = status;
        this.code = code;
    }

    public HttpStatus status() { return status; }
    public ProblemCode code() { return code; }
}
