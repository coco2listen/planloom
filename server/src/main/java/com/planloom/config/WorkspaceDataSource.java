package com.planloom.config;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.pool.HikariPool;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.sql.Statement;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.datasource.AbstractDataSource;

/**
 * 挂载规划空间的业务连接池，并在数据库文件缺失时拒绝访问。
 *
 * @author silas
 * @since 2026-12-03
 */
public final class WorkspaceDataSource extends AbstractDataSource implements AutoCloseable {
    /** 探针和定时任务借用同一个池，等待时间低于调用方超时和定时采样间隔。 */
    private static final long SHORT_WAIT_MILLIS = 100;
    private static final ScopedValue<Boolean> SHORT_WAIT = ScopedValue.newInstance();

    /**
     * 作为一个整体发布数据库文件和对应的连接池。
     *
     * @author silas
     * @since 2026-12-03
     */
    private record Mount(Path path, HikariDataSource pool, AtomicBoolean lastHealthy) {
        private boolean available() {
            return Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS);
        }
    }

    private volatile Mount mount;

    public synchronized void activate(Path database, HikariDataSource pool) {
        if (mount != null) {
            throw new IllegalStateException("Data source already active");
        }
        mount = new Mount(database, pool, new AtomicBoolean(true));
    }

    @Override
    public Connection getConnection() throws SQLException {
        HikariDataSource pool = activePool();
        return SHORT_WAIT.isBound() ? borrowBriefly(pool) : pool.getConnection();
    }

    @Override
    public Connection getConnection(String username, String password) throws SQLException {
        return activePool().getConnection(username, password);
    }

    @Override
    public <T> T unwrap(Class<T> type) throws SQLException {
        if (type.isInstance(this)) {
            return type.cast(this);
        }
        return activePool().unwrap(type);
    }

    @Override
    public boolean isWrapperFor(Class<?> type) throws SQLException {
        Mount current = mount;
        return type.isInstance(this) || current != null && current.pool().isWrapperFor(type);
    }

    private HikariDataSource activePool() {
        Mount current = mount;
        if (current == null || !current.available()) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, ProblemCode.SERVICE_UNAVAILABLE,
                "规划空间数据库不可用");
        }
        return current.pool();
    }

    public boolean available() {
        Mount current = mount;
        return current != null && current.available();
    }

    public <T> T withShortConnectionWait(Supplier<T> operation) {
        return ScopedValue.where(SHORT_WAIT, true).call(operation::get);
    }

    private static Connection borrowBriefly(HikariDataSource dataSource) throws SQLException {
        // HikariDataSource 按池的默认超时借用；HikariPool 支持在原池上指定本次等待时长。
        HikariPool pool = (HikariPool)dataSource.getHikariPoolMXBean();
        return pool.getConnection(SHORT_WAIT_MILLIS);
    }

    public boolean healthy() {
        Mount current = mount;
        if (current == null || !current.available() || current.pool().isClosed()) {
            return false;
        }
        try (Connection connection = borrowBriefly(current.pool()); Statement statement = connection.createStatement();
            ResultSet result =
                statement.executeQuery("SELECT id FROM planning_space WHERE setup_completed_at IS NOT NULL")) {
            boolean healthy = result.next();
            current.lastHealthy().set(healthy);
            return healthy;
        } catch (SQLTransientConnectionException busy) {
            // 唯一连接正在服务时，沿用最近的检查结果。物理连接消失仍视为故障。
            return current.available() && current.pool().getHikariPoolMXBean().getTotalConnections() > 0
                && current.lastHealthy().get();
        } catch (SQLException failure) {
            current.lastHealthy().set(false);
            return false;
        }
    }

    @Override
    public synchronized void close() {
        Mount current = mount;
        mount = null;
        if (current != null) {
            current.pool().close();
        }
    }
}
