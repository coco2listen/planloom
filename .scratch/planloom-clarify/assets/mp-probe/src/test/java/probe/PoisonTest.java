package probe;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import org.junit.jupiter.api.Test;
import org.sqlite.SQLiteConfig;

class PoisonTest {
    @Test
    void failedBeginImmediate() throws Exception {
        Path db = Files.createTempDirectory("mp-poison").resolve("x.db");
        try (Connection c = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.DEFERRED, 200).getConnection();
             Statement s = c.createStatement()) {
            s.execute("CREATE TABLE t(id INTEGER PRIMARY KEY, n INTEGER)");
            s.execute("INSERT INTO t VALUES (1, 0)");
        }
        // 1) 纯 JDBC
        try (Connection holder = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 200).getConnection();
             Connection c = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 200).getConnection()) {
            holder.setAutoCommit(false);
            try { c.setAutoCommit(false); } catch (SQLException e) { System.out.println("PROBE raw begin failed: " + ((org.sqlite.SQLiteException) e).getResultCode()); }
            System.out.println("PROBE raw after failed begin: getAutoCommit=" + c.getAutoCommit());
            try { c.createStatement().executeUpdate("UPDATE t SET n = n + 1"); System.out.println("PROBE raw stmt ok (ran outside any tx?)"); } catch (SQLException e) { System.out.println("PROBE raw stmt: " + e.getMessage()); }
            try { c.commit(); System.out.println("PROBE raw commit ok"); } catch (SQLException e) { System.out.println("PROBE raw commit: " + e.getMessage()); }
            holder.rollback();
        }
        // 2) Hikari：失败的 begin 之后连接是否被带回池中并被下一个借用者撞上
        for (String mode : new String[] {"default", "evictOnBusy"}) {
            HikariDataSource p = mode.equals("default")
                    ? PoolFactory.poolWithoutEviction("p-" + mode, db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 200, 1)
                    : PoolFactory.pool("p-" + mode, db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 200, 1, false);
            try (Connection holder = PoolFactory.raw(db.toString(), SQLiteConfig.TransactionMode.IMMEDIATE, 200).getConnection()) {
                holder.setAutoCommit(false);
                try (Connection c = p.getConnection()) {
                    try { c.setAutoCommit(false); } catch (SQLException e) { System.out.println("PROBE " + mode + " begin failed: " + ((org.sqlite.SQLiteException) e).getResultCode()); }
                }
                holder.rollback();
            }
            try (Connection c = p.getConnection()) {
                System.out.println("PROBE " + mode + " next borrower: getAutoCommit=" + c.getAutoCommit());
                try { c.createStatement().executeUpdate("UPDATE t SET n = n + 1"); } catch (SQLException e) { System.out.println("PROBE " + mode + " stmt: " + e.getMessage()); }
                try { c.commit(); System.out.println("PROBE " + mode + " commit ok"); } catch (SQLException e) { System.out.println("PROBE " + mode + " next borrower commit: " + e.getMessage()); }
            }
            p.close();
        }
    }
}
