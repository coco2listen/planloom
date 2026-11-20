package probe;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.SQLExceptionOverride;
import java.sql.SQLException;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

public final class PoolFactory {
    private PoolFactory() {}

    public static SQLiteDataSource raw(String path, SQLiteConfig.TransactionMode mode, int busyMs) {
        SQLiteConfig c = new SQLiteConfig();
        c.setJournalMode(SQLiteConfig.JournalMode.WAL);
        c.enforceForeignKeys(true);
        c.setBusyTimeout(busyMs);
        c.setTransactionMode(mode);
        SQLiteDataSource ds = new SQLiteDataSource(c);
        ds.setUrl("jdbc:sqlite:" + path);
        return ds;
    }

    public static HikariDataSource pool(String name, String path, SQLiteConfig.TransactionMode mode, int busyMs,
                                        int size, boolean queryOnly) {
        return build(name, path, mode, busyMs, size, queryOnly, true);
    }

    /** 对照用：不驱逐 begin 失败的连接。 */
    public static HikariDataSource poolWithoutEviction(String name, String path, SQLiteConfig.TransactionMode mode,
                                                       int busyMs, int size) {
        return build(name, path, mode, busyMs, size, false, false);
    }

    private static HikariDataSource build(String name, String path, SQLiteConfig.TransactionMode mode, int busyMs,
                                          int size, boolean queryOnly, boolean evictOnBusy) {
        HikariConfig h = new HikariConfig();
        h.setPoolName(name);
        h.setDataSource(raw(path, mode, busyMs));
        h.setMaximumPoolSize(size);
        h.setMinimumIdle(0);
        h.setInitializationFailTimeout(-1);
        if (queryOnly) {
            h.setConnectionInitSql("PRAGMA query_only=ON");
        }
        if (evictOnBusy) {
            h.setExceptionOverrideClassName(EvictOnBusy.class.getName());
        }
        return new HikariDataSource(h);
    }

    /**
     * sqlite-jdbc 的 setAutoCommit(false) 在 BEGIN IMMEDIATE 因 SQLITE_BUSY 失败后，连接仍标记 autoCommit=false 却没有活动事务；
     * Hikari 并不知情，会把它交给下一个借用者。BUSY 时驱逐连接，避免带伤复用。
     */
    public static class EvictOnBusy implements SQLExceptionOverride {
        @java.lang.Override
        public Override adjudicate(SQLException e) {
            return (e.getErrorCode() & 0xff) == 5 ? Override.MUST_EVICT : Override.CONTINUE_EVICT;
        }
    }
}
