package probe;

import static org.assertj.core.api.Assertions.assertThat;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteException;

/** busy_timeout=200ms，真实栈上观察 SQLITE_BUSY 与失败后的恢复；同时用纯 JDBC 对照 DEFERRED 读升级写。 */
@SpringBootTest(properties = {"probe.busy-timeout-ms=200", "probe.lazy=${probe.lazy.test:false}"})
class BusyIT {
    @Autowired RoutingDs routing;
    @Autowired SetupService setup;
    @Autowired ItemService items;
    static Path dir;

    @Test
    void busyAndRecovery() throws Exception {
        dir = Files.createTempDirectory("mp-busy");
        setup.setup(dir.toString());
        int before = items.counterNoTx();
        ExecutorService ex = Executors.newCachedThreadPool();
        Future<?> holder = ex.submit(() -> { items.holdWrite(1500); return null; });
        Thread.sleep(300);
        long t0 = System.nanoTime();
        Throwable err = null;
        try { items.increment(); } catch (Throwable e) { err = e; }
        long ms = (System.nanoTime() - t0) / 1_000_000;
        assertThat(err).isNotNull();
        List<Throwable> chain = new ArrayList<>();
        for (Throwable t = err; t != null; t = t.getCause()) chain.add(t);
        System.out.println("PROBE busy after " + ms + "ms; chain=" + chain.stream().map(t -> t.getClass().getSimpleName()).toList());
        if (err instanceof org.springframework.transaction.TransactionSystemException tse) {
            Throwable app = tse.getApplicationException();
            System.out.println("PROBE busy TransactionSystemException message=" + tse.getMessage());
            System.out.println("PROBE busy applicationException=" + (app == null ? null : app.getClass().getName() + ": " + app.getMessage()));
            System.out.println("PROBE busy suppressed=" + java.util.Arrays.toString(tse.getSuppressed()));
        }
        err.printStackTrace(System.out);
        SQLiteException se = (SQLiteException) chain.stream().filter(t -> t instanceof SQLiteException).findFirst().orElseThrow();
        System.out.println("PROBE busy resultCode=" + se.getResultCode() + " msg=" + se.getMessage());
        holder.get();
        // 失败事务不留痕：计数只来自持锁者那一次
        assertThat(items.counterNoTx()).isEqualTo(before + 1);
        // 连接池无泄漏的事务态连接，恢复后可继续写
        HikariDataSource w = (HikariDataSource) routing.targets().get("w");
        System.out.println("PROBE pool w active=" + w.getHikariPoolMXBean().getActiveConnections() + " total=" + w.getHikariPoolMXBean().getTotalConnections());
        assertThat(w.getHikariPoolMXBean().getActiveConnections()).isZero();
        assertThat(err).isInstanceOf(org.springframework.transaction.CannotCreateTransactionException.class);
        assertThat(se.getResultCode().name()).startsWith("SQLITE_BUSY");
        for (int i = 0; i < 50; i++) items.increment();
        assertThat(items.counterNoTx()).isEqualTo(before + 51);
        // 重试可成功：持锁 600ms，busy_timeout=200ms，应用层重试一次
        Future<?> holder2 = ex.submit(() -> { items.holdWrite(600); return null; });
        Thread.sleep(150);
        int attempts = 0;
        while (true) {
            attempts++;
            try { items.increment(); break; } catch (Throwable e) { if (attempts > 10) throw e; }
        }
        holder2.get();
        System.out.println("PROBE retry succeeded after attempts=" + attempts);
        ex.shutdown();
    }

    @Test
    void deferredReadThenWriteFailsImmediately() throws Exception {
        Path d = Files.createTempDirectory("mp-deferred");
        Path db = d.resolve("x.db");
        try (Connection c = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.DEFERRED, 5000).getConnection();
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE t(id INTEGER PRIMARY KEY, n INTEGER)");
            s.execute("INSERT INTO t VALUES (1, 0)");
        }
        try (Connection a = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.DEFERRED, 5000).getConnection();
             Connection b = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 5000).getConnection()) {
            a.setAutoCommit(false);
            a.createStatement().executeQuery("SELECT n FROM t").close();
            b.setAutoCommit(false);
            b.createStatement().executeUpdate("UPDATE t SET n = n + 1");
            b.commit();
            long t0 = System.nanoTime();
            try {
                a.createStatement().executeUpdate("UPDATE t SET n = n + 10");
                System.out.println("PROBE deferred upgrade: NO ERROR");
            } catch (SQLiteException e) {
                System.out.println("PROBE deferred upgrade -> " + e.getResultCode() + " after " + (System.nanoTime() - t0) / 1_000_000 + "ms (busy_timeout=5000)");
                assertThat(e.getResultCode().name()).startsWith("SQLITE_BUSY");
            }
            a.rollback();
        }
    }
}
