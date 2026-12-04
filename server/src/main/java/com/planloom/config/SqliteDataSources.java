package com.planloom.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.SQLExceptionOverride;
import java.nio.file.Path;
import java.sql.SQLException;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

/**
 * 创建 SQLite 数据源及 Hikari 连接池，统一外键、WAL 和忙锁设置。
 *
 * @author silas
 * @since 2026-11-20
 */
public final class SqliteDataSources {
    private SqliteDataSources() {}

    public static SQLiteDataSource writable(Path database) {
        SQLiteConfig config = new SQLiteConfig();
        config.enforceForeignKeys(true);
        config.setJournalMode(SQLiteConfig.JournalMode.WAL);
        config.setBusyTimeout(1500);
        SQLiteDataSource dataSource = new SQLiteDataSource(config);
        dataSource.setUrl("jdbc:sqlite:" + database);
        return dataSource;
    }

    public static HikariDataSource pool(Path database) {
        HikariConfig config = new HikariConfig();
        config.setPoolName("planloom");
        config.setDataSource(writable(database));
        config.setMaximumPoolSize(1);
        config.setConnectionTimeout(2500);
        config.setExceptionOverride(new EvictClosedConnection());
        return new HikariDataSource(config);
    }

    /**
     * 识别 SQLite JDBC 无 SQLSTATE 的物理连接关闭错误。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static final class EvictClosedConnection implements SQLExceptionOverride {
        @java.lang.Override
        public SQLExceptionOverride.Override adjudicate(SQLException failure) {
            return "database connection closed".equals(failure.getMessage())
                ? SQLExceptionOverride.Override.MUST_EVICT
                : SQLExceptionOverride.Override.CONTINUE_EVICT;
        }
    }
}
