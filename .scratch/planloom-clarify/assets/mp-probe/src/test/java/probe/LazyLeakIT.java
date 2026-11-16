package probe;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Files;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {"probe.busy-timeout-ms=200", "probe.lazy=true"})
class LazyLeakIT {
    @Autowired RoutingDs routing;
    @Autowired SetupService setup;
    @Autowired ItemService items;

    @Test
    void leak() throws Exception {
        setup.setup(Files.createTempDirectory("mp-lazy").toString());
        HikariDataSource w = (HikariDataSource) routing.targets().get("w");
        ExecutorService ex = Executors.newCachedThreadPool();
        Future<?> holder = ex.submit(() -> { items.holdWrite(1500); return null; });
        Thread.sleep(300);
        System.out.println("PROBE lazy-leak holder running: active=" + w.getHikariPoolMXBean().getActiveConnections());
        try { items.increment(); } catch (Throwable e) { System.out.println("PROBE lazy-leak err=" + e.getClass().getSimpleName()); }
        System.out.println("PROBE lazy-leak after failed call (holder still running): active=" + w.getHikariPoolMXBean().getActiveConnections());
        holder.get();
        Thread.sleep(300);
        System.out.println("PROBE lazy-leak after holder done: active=" + w.getHikariPoolMXBean().getActiveConnections() + " idle=" + w.getHikariPoolMXBean().getIdleConnections());
        ex.shutdown();
    }
}
