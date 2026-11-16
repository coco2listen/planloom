package probe;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class Advice {
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, String>> handle(Exception e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof NotInitializedException) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code", "NOT_INITIALIZED"));
            }
            if (t instanceof IllegalStateException s && s.getMessage() != null
                    && (s.getMessage().equals("ALREADY_INITIALIZED") || s.getMessage().equals("SETUP_IN_PROGRESS"))) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("code", s.getMessage()));
            }
        }
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("code", "INTERNAL", "type", e.getClass().getName(), "message", String.valueOf(e.getMessage())));
    }
}
