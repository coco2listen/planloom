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
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 按事务是否只读选择规划空间连接池。
 *
 * @author silas
 * @since 2026-11-20
 */
public final class RoutingDataSource extends AbstractRoutingDataSource implements AutoCloseable {
    /** 事务获取连接时使用的只读标记，事务管理器开始事务后清理。 */
    private static final ThreadLocal<Boolean> BEGIN_READ_ONLY = new ThreadLocal<>();
    private volatile HikariDataSource readPool;
    private HikariDataSource writePool;
    private Path databasePath;

    public RoutingDataSource() {
        super.setTargetDataSources(Map.of());
        super.setLenientFallback(false);
    }

    /**
     * 在 Spring 发布事务只读状态前，向当前线程提供获取连接时所需的路由条件。
     *
     * @param readOnly 新事务是否只读
     * @param begin 开始新事务的操作
     */
    static void beginTransaction(boolean readOnly, Runnable begin) {
        BEGIN_READ_ONLY.set(readOnly);
        try {
            begin.run();
        } finally {
            BEGIN_READ_ONLY.remove();
        }
    }

    @Override
    protected Object determineCurrentLookupKey() {
        if (databasePath == null || !Files.isRegularFile(databasePath, LinkOption.NOFOLLOW_LINKS)) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, ProblemCode.SERVICE_UNAVAILABLE,
                "规划空间数据库不可用");
        }
        Boolean hint = BEGIN_READ_ONLY.get();
        return hint == null ? TransactionSynchronizationManager.isCurrentTransactionReadOnly() : hint;
    }

    public synchronized void activate(Path database, HikariDataSource read, HikariDataSource write) {
        if (readPool != null) {
            throw new IllegalStateException("Data source already active");
        }
        setTargetDataSources(Map.of(true, read, false, write));
        afterPropertiesSet();
        databasePath = database;
        writePool = write;
        readPool = read;
    }

    public boolean available() {
        Path path = databasePath;
        return readPool != null && path != null && Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS);
    }

    public boolean healthy() {
        HikariDataSource read = readPool;
        Path path = databasePath;
        if (read == null || path == null || !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        try (Connection connection = read.getConnection(); Statement statement = connection.createStatement()) {
            statement.setQueryTimeout(1);
            try (ResultSet result =
                statement.executeQuery("SELECT id FROM planning_space WHERE setup_completed_at IS NOT NULL")) {
                return result.next();
            }
        } catch (SQLException e) {
            return false;
        }
    }

    @Override
    public synchronized void close() {
        if (readPool != null) {
            readPool.close();
            writePool.close();
            readPool = null;
            writePool = null;
            databasePath = null;
        }
    }
}
