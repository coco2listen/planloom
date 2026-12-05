package com.planloom;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.sqlite.SQLiteConfig;
import org.sqlite.SQLiteDataSource;

/**
 * 为依赖历史时间窗口的测试配置隔离数据库的初始日界。
 *
 * @author silas
 * @since 2026-11-21
 */
public final class IsolatedWorkspace {
    private IsolatedWorkspace() {}

    public static void configure(DynamicPropertyRegistry properties, Path home) {
        configure(properties, home, home.resolve("Planloom"));
    }

    public static void configure(DynamicPropertyRegistry properties, Path home, Path workspace) {
        properties.add("PLANLOOM_HOME", home::toString);
        properties.add("spring.datasource.url", () -> "jdbc:sqlite:" + workspace.resolve("planloom.db"));
        properties.add("spring.flyway.target", () -> "29");
    }

    public static SQLiteDataSource sqlite(Path file) {
        SQLiteConfig config = new SQLiteConfig();
        config.enforceForeignKeys(true);
        SQLiteDataSource source = new SQLiteDataSource(config);
        source.setUrl("jdbc:sqlite:" + file);
        return source;
    }

    /**
     * 持有业务连接时等待后续并发请求进入同一连接池。
     *
     * @param source 业务数据源
     */
    public static void awaitWaitingConnection(DataSource source) {
        try {
            HikariPoolMXBean pool = source.unwrap(HikariDataSource.class).getHikariPoolMXBean();
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (pool.getThreadsAwaitingConnection() == 0) {
                if (System.nanoTime() >= deadline) {
                    throw new IllegalStateException("后续请求未进入业务连接池");
                }
                Thread.sleep(1);
            }
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(failure);
        } catch (SQLException failure) {
            throw new IllegalStateException(failure);
        }
    }

    /**
     * 在支持历史活动的测试规划空间中换用指定时区和日界。
     *
     * @param workspace 自动建库后的测试目录
     * @param zone 时区
     * @param boundary 日界
     * @throws SQLException SQLite 写入失败
     */
    public static void setInitialBoundary(Path workspace, String zone, String boundary) throws SQLException {
        Path database = workspace.resolve("planloom.db");
        if (!Files.isRegularFile(database)) {
            throw new IllegalStateException("测试规划空间数据库不存在");
        }
        try (Connection connection = DriverManager.getConnection("jdbc:sqlite:" + database);
            PreparedStatement statement = connection.prepareStatement("""
                UPDATE day_boundary_setting SET zone_id = ?, boundary_time = ?
                WHERE id = (SELECT MIN(id) FROM day_boundary_setting)
                  AND (zone_id != ? OR boundary_time != ?)
                """)) {
            statement.setString(1, zone);
            statement.setString(2, boundary);
            statement.setString(3, zone);
            statement.setString(4, boundary);
            statement.executeUpdate();
        }
    }
}
