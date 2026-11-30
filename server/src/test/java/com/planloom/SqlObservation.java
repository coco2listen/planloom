package com.planloom;

import java.sql.Connection;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.function.Consumer;
import java.util.function.Predicate;
import org.apache.ibatis.executor.statement.StatementHandler;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.plugin.Interceptor;
import org.apache.ibatis.plugin.Intercepts;
import org.apache.ibatis.plugin.Invocation;
import org.apache.ibatis.plugin.Signature;
import org.apache.ibatis.reflection.SystemMetaObject;

/**
 * 在测试请求所在的线程观测符合筛选条件的 MyBatis 语句和实际 JDBC 连接数。
 *
 * @author silas
 * @since 2026-11-20
 */
@Intercepts(@Signature(type = StatementHandler.class, method = "prepare", args = {Connection.class, Integer.class}))
public class SqlObservation implements Interceptor {
    /**
     * 请求返回值与该请求内被观测到的语句数和不同 JDBC 连接数。
     *
     * @param <T> 请求返回值类型
     * @author silas
     * @since 2026-11-20
     */
    public record Sample<T>(T response, int statements, int connections) {
    }

    /**
     * 保存当前线程单次观测的筛选条件、语句计数和按对象身份去重的连接。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static class Recording {
        private final Predicate<StatementSample> include;
        private final Consumer<StatementSample> observe;
        private final Set<Connection> connections = Collections.newSetFromMap(new IdentityHashMap<>());
        private int statements;

        private Recording(Predicate<StatementSample> include, Consumer<StatementSample> observe) {
            this.include = include;
            this.observe = observe;
        }
    }

    private final ThreadLocal<Recording> active = new ThreadLocal<>();

    /**
     * 单条 SQL 及其使用的 JDBC 连接。
     *
     * @author silas
     * @since 2026-11-20
     */
    public record StatementSample(String sql, Connection connection, String statementId) {
    }

    public <T> Sample<T> measure(Callable<T> request, Predicate<String> include) throws Exception {
        return measure(request, include, statement -> {
        });
    }

    public <T> Sample<T> measure(Callable<T> request, Predicate<String> include,
        Consumer<StatementSample> observe) throws Exception {
        return measureStatements(request, statement -> include.test(statement.sql()), observe);
    }

    public <T> Sample<T> measureStatements(Callable<T> request, Predicate<StatementSample> include,
        Consumer<StatementSample> observe) throws Exception {
        Recording recording = new Recording(include, observe);
        active.set(recording);
        try {
            T response = request.call();
            return new Sample<>(response, recording.statements, recording.connections.size());
        } finally {
            active.remove();
        }
    }

    @Override
    public Object intercept(Invocation invocation) throws Throwable {
        Recording recording = active.get();
        if (recording != null) {
            StatementHandler handler = (StatementHandler)invocation.getTarget();
            String sql = handler.getBoundSql().getSql().strip().toLowerCase(Locale.ROOT);
            Connection connection = (Connection)invocation.getArgs()[0];
            MappedStatement mapped = (MappedStatement)SystemMetaObject.forObject(handler)
                .getValue("delegate.mappedStatement");
            StatementSample statement = new StatementSample(sql, connection, mapped.getId());
            if (recording.include.test(statement)) {
                recording.statements++;
                recording.connections.add(connection);
                recording.observe.accept(statement);
            }
        }
        return invocation.proceed();
    }
}
