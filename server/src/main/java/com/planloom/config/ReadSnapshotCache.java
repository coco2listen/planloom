package com.planloom.config;

import java.lang.ref.WeakReference;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.WeakHashMap;
import java.util.function.Predicate;
import java.util.function.Supplier;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.jdbc.datasource.ConnectionHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.sqlite.SQLiteConnection;

/**
 * 在同一物理只读连接上复用最近使用的查询结果。其他连接提交后 SQLite 会改变该连接的数据版本。
 *
 * @author silas
 * @since 2026-12-01
 */
@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
public final class ReadSnapshotCache<K, V> {
    private final RoutingDataSource dataSource;

    /** 每个读取入口在一条连接上保留的最近筛选条件数。 */
    private static final int MAX_QUERIES = 4;
    private final Map<SQLiteConnection, WeakReference<Queries<K, V>>> entries =
        Collections.synchronizedMap(new WeakHashMap<>());

    public ReadSnapshotCache(RoutingDataSource dataSource) {
        this.dataSource = dataSource;
    }

    public V read(LocalDate today, K key, Supplier<V> load) {
        return read(today, key, value -> true, load);
    }

    public V read(LocalDate today, K key, Predicate<V> current, Supplier<V> load) {
        if (!TransactionSynchronizationManager.isCurrentTransactionReadOnly()
            || !TransactionSynchronizationManager.isSynchronizationActive()
            || !(TransactionSynchronizationManager.getResource(dataSource) instanceof ConnectionHolder holder)) {
            return load.get();
        }
        ReadVersion stamp = stamp(holder.getConnection());
        if (stamp == null) {
            return load.get();
        }
        WeakReference<Queries<K, V>> reference = entries.get(stamp.connection());
        Queries<K, V> queries = reference == null ? null : reference.get();
        if (queries == null || queries.version() != stamp.version() || !today.equals(queries.today())) {
            queries = new Queries<>(stamp.version(), today, new LinkedHashMap<>(MAX_QUERIES, 1.0f, true));
            entries.put(stamp.connection(), new WeakReference<>(queries));
        }
        // 池中的物理连接同时只借给一个事务，筛选结果在归还连接前完成访问。
        V previous = queries.results().get(key);
        if (previous != null && current.test(previous)) {
            return previous;
        }
        V value = load.get();
        queries.results().put(key, value);
        if (queries.results().size() > MAX_QUERIES) {
            queries.results().pollFirstEntry();
        }
        return value;
    }

    private static ReadVersion stamp(Connection connection) {
        for (TransactionSynchronization participant : TransactionSynchronizationManager.getSynchronizations()) {
            if (participant instanceof ReadVersion existing && existing.borrowed() == connection) {
                return existing;
            }
        }
        // 读取真实的 schema 行固定读快照，让版本号与后续查询对应同一个 WAL 视图。
        try (Statement statement = connection.createStatement(); ResultSet row = statement.executeQuery(
            "SELECT rootpage, (SELECT data_version FROM pragma_data_version) FROM main.sqlite_schema LIMIT 1")) {
            if (!row.next()) {
                return null;
            }
            ReadVersion value = new ReadVersion(connection, connection.unwrap(SQLiteConnection.class), row.getLong(2));
            TransactionSynchronizationManager.registerSynchronization(value);
            return value;
        } catch (SQLException failure) {
            return null;
        }
    }

    /**
     * 当前只读事务首次观察到的数据版本。Spring 会在挂起事务时一同挂起此对象。
     *
     * @author silas
     * @since 2026-12-01
     */
    private record ReadVersion(Connection borrowed, SQLiteConnection connection,
        long version) implements TransactionSynchronization {
    }

    /**
     * 同一业务日、同一数据库快照下的最近筛选结果。
     *
     * @author silas
     * @since 2026-12-01
     */
    private record Queries<K, V>(long version, LocalDate today, LinkedHashMap<K, V> results) {
    }
}
