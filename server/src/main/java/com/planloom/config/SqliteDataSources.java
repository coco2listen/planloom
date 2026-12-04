package com.planloom.config;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Path;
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
        return new HikariDataSource(config);
    }
}
