package com.planloom.common.exception;

import com.planloom.generated.model.FieldError;
import com.planloom.generated.model.Problem;
import com.planloom.generated.model.ProblemCode;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

public final class Problems {
    public static final MediaType PROBLEM_JSON = MediaType.APPLICATION_PROBLEM_JSON;

    private Problems() {}

    public static Problem of(HttpStatus status, ProblemCode code, String detail) {
        Problem p = new Problem(
                URI.create("urn:planloom:problem:" + code.getValue().toLowerCase(Locale.ROOT).replace('_', '-')),
                status.getReasonPhrase(), status.value(), code);
        p.setDetail(detail);
        return p;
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
