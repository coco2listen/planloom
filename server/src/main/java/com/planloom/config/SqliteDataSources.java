package com.planloom.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.SQLExceptionOverride;
import java.nio.file.Path;
import java.sql.SQLException;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

/**
 * 按读写用途创建 SQLite 数据源及 Hikari 连接池，统一外键、WAL 和忙锁设置。
 *
 * @author silas
 * @since 2026-11-20
 */
public final class SqliteDataSources {
    private SqliteDataSources() {}

    public static SQLiteDataSource writable(Path database) {
        return source(database, false);
    }

    private static SQLiteDataSource source(Path database, boolean immediate) {
        SQLiteConfig config = new SQLiteConfig();
        config.enforceForeignKeys(true);
        config.setJournalMode(SQLiteConfig.JournalMode.WAL);
        config.setBusyTimeout(1500);
        if (immediate) {
            config.setTransactionMode(SQLiteConfig.TransactionMode.IMMEDIATE);
        }
        SQLiteDataSource dataSource = new SQLiteDataSource(config);
        dataSource.setUrl("jdbc:sqlite:" + database);
        return dataSource;
    }

    public static HikariDataSource pool(Path database, boolean readOnly) {
        HikariConfig config = new HikariConfig();
        config.setPoolName(readOnly ? "planloom-read" : "planloom-write");
        config.setDataSource(source(database, !readOnly));
        config.setMaximumPoolSize(4);
        config.setMinimumIdle(0);
        config.setInitializationFailTimeout(-1);
        config.setConnectionTimeout(2500);
        config.setExceptionOverrideClassName(EvictOnBusy.class.getName());
        if (readOnly) {
            config.setConnectionInitSql("PRAGMA query_only=ON");
        }
        return new HikariDataSource(config);
    }

    /**
     * 在 SQLite 返回 SQLITE_BUSY 时淘汰连接，避免失效事务状态污染后续借用。
     *
     * @author silas
     * @since 2026-11-20
     */
    public static class EvictOnBusy implements SQLExceptionOverride {
        @java.lang.Override
        public Override adjudicate(SQLException e) {
            return (e.getErrorCode() & 0xff) == 5 ? Override.MUST_EVICT : Override.CONTINUE_EVICT;
        }
    }
}
