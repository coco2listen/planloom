package probe;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.sqlite.SQLiteConfig;

@Service
public class SetupService {
    private final RoutingDs routing;
    private final int busyMs;
    private final ReentrantLock lock = new ReentrantLock();

    public SetupService(RoutingDs routing, @Value("${probe.busy-timeout-ms}") int busyMs) {
        this.routing = routing;
        this.busyMs = busyMs;
    }

    /** 创建 planloom.db、迁移，成功后才激活路由；失败保持未初始化。 */
    public void setup(String dir) throws Exception {
        if (!lock.tryLock()) {
            throw new IllegalStateException("SETUP_IN_PROGRESS");
        }
        try {
            if (routing.isReady()) {
                throw new IllegalStateException("ALREADY_INITIALIZED");
            }
            Path db = Path.of(dir).resolve("planloom.db");
            Files.createDirectories(db.getParent());
            Flyway.configure()
                    .dataSource(PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.DEFERRED, busyMs))
                    .locations("classpath:db/migration")
                    .load()
                    .migrate();
            Map<Object, DataSource> t = Map.of(
                    "w", PoolFactory.pool("w", db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, busyMs, 4, false),
                    "r", PoolFactory.pool("r", db.toString(), SQLiteConfig.TransactionMode.DEFERRED, busyMs, 4, true));
            routing.activate(t);
        } finally {
            lock.unlock();
        }
    }
}
