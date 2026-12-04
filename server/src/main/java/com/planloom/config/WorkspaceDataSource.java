package com.planloom.config;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.zaxxer.hikari.HikariDataSource;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.jdbc.datasource.DataSourceUtils;

/**
 * 挂载规划空间的业务连接池，并在数据库文件缺失时拒绝访问。
 *
 * @author silas
 * @since 2026-12-03
 */
public final class WorkspaceDataSource extends AbstractDataSource implements AutoCloseable {
    /**
     * 作为一个整体发布数据库文件和对应的连接池。
     *
     * @author silas
     * @since 2026-12-03
     */
    private record Mount(Path path, HikariDataSource pool) {
        private boolean available() {
            return Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS);
        }
    }

    private volatile Mount mount;

    public synchronized void activate(Path database, HikariDataSource pool) {
        if (mount != null) {
            throw new IllegalStateException("Data source already active");
        }
        mount = new Mount(database, pool);
    }

    @Override
    public Connection getConnection() throws SQLException {
        return activePool().getConnection();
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

    public boolean healthy() {
        if (!available()) {
            return false;
        }
        Connection connection = null;
        try {
            connection = DataSourceUtils.doGetConnection(this);
            try (Statement statement = connection.createStatement();
                ResultSet result =
                    statement.executeQuery("SELECT id FROM planning_space WHERE setup_completed_at IS NOT NULL")) {
                return result.next();
            }
        } catch (SQLException | BusinessException e) {
            return false;
        } finally {
            DataSourceUtils.releaseConnection(connection, this);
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
