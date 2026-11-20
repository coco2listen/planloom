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
import javax.sql.DataSource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 初始化期间路由到线程私有数据库，其余请求在规划空间启用后按读写事务选池。
 *
 * @author silas
 * @since 2026-11-20
 */
public class RoutingDataSource extends AbstractRoutingDataSource implements AutoCloseable {
    /** 事务获取连接时使用的只读标记，事务管理器开始事务后清理。 */
    static final ThreadLocal<Boolean> BEGIN_READ_ONLY = new ThreadLocal<>();
    private final ThreadLocal<DataSource> initializationTarget = new ThreadLocal<>();
    private volatile HikariDataSource readPool;
    private HikariDataSource writePool;
    private Path databasePath;

    public RoutingDataSource() {
        setTargetDataSources(Map.of());
        setLenientFallback(false);
    }

    public void initializeWith(DataSource target, Runnable transaction) {
        if (isReady() || initializationTarget.get() != null
                || TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Initialization requires a private database and a new transaction");
        }
        initializationTarget.set(target);
        try {
            transaction.run();
        } finally {
            initializationTarget.remove();
        }
    }

    @Override
    protected DataSource determineTargetDataSource() {
        DataSource target = initializationTarget.get();
        // 初始化线程可与 Spring 事务共享待激活连接，其他线程仍按正常就绪状态访问。
        return target == null ? super.determineTargetDataSource() : target;
    }

    @Override
    protected Object determineCurrentLookupKey() {
        if (!isReady()) {
            throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.NOT_INITIALIZED, "请先初始化规划空间");
        }
        if (!Files.isRegularFile(databasePath, LinkOption.NOFOLLOW_LINKS)) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "规划空间数据库不可用");
        }
        Boolean hint = BEGIN_READ_ONLY.get();
        return hint == null ? TransactionSynchronizationManager.isCurrentTransactionReadOnly() : hint;
    }

    public synchronized void activate(Path database, HikariDataSource read, HikariDataSource write) {
        if (isReady()) {
            throw new IllegalStateException("Data source already active");
        }
        setTargetDataSources(Map.of(true, read, false, write));
        afterPropertiesSet();
        databasePath = database;
        writePool = write;
        readPool = read;
    }

    public boolean isReady() {
        return readPool != null;
    }

    public boolean healthy() {
        HikariDataSource read = readPool;
        if (read == null) {
            return true;
        }
        if (!Files.isRegularFile(databasePath, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        try (Connection connection = read.getConnection(); Statement statement = connection.createStatement()) {
            statement.setQueryTimeout(1);
            try (ResultSet result = statement.executeQuery("SELECT id FROM planning_space WHERE setup_completed_at IS NOT NULL")) {
                return result.next();
            }
        } catch (SQLException e) {
            return false;
        }
    }

    @Override
    public synchronized void close() {
        if (isReady()) {
            readPool.close();
            writePool.close();
            readPool = null;
        }
    }
}
