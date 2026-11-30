package com.planloom;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.sqlite.BusyHandler;
import org.sqlite.SQLiteConnection;

/**
 * 为依赖历史时间窗口的测试配置隔离数据库的初始日界。
 *
 * @author silas
 * @since 2026-11-21
 */
public final class IsolatedWorkspace {
    private IsolatedWorkspace() {}

    /**
     * 同时借出各写连接并注册锁竞争观察器，逐层归还并保留关闭异常。
     *
     * @param source 夹具的写连接池
     * @param remaining 待设置的连接数
     * @param onBusy SQLite 锁竞争时的同步操作
     * @throws SQLException SQLite 连接或回调注册失败
     */
    public static void observeWriteLocks(DataSource source, int remaining, Runnable onBusy) throws SQLException {
        if (remaining == 0) {
            return;
        }
        try (Connection connection = source.getConnection()) {
            BusyHandler.setHandler(connection.unwrap(SQLiteConnection.class), new BusyHandler() {
                @Override
                protected int callback(int attempts) {
                    onBusy.run();
                    return 1;
                }
            });
            observeWriteLocks(source, remaining - 1, onBusy);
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
