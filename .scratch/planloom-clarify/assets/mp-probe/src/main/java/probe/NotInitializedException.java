package probe;

public class NotInitializedException extends RuntimeException {
    public NotInitializedException() {
        super("NOT_INITIALIZED");
    }
}
