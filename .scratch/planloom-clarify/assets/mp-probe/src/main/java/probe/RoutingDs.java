package probe;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.lookup.AbstractRoutingDataSource;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** 唯一的 DataSource bean：/setup 前没有目标，激活后按事务只读标志路由到写池或读池。 */
public class RoutingDs extends AbstractRoutingDataSource {
    /** 先写 targetDataSources 与 resolvedDataSources，最后写 ready；determineCurrentLookupKey 先读 ready，形成 happens-before。 */
    private volatile boolean ready;
    private volatile Map<Object, DataSource> targets = Map.of();
    /** 事务管理器在 doBegin 取连接时，TransactionSynchronizationManager 的只读标志尚未设置，用它传递事务定义的只读意图。 */
    static final ThreadLocal<Boolean> BEGIN_READ_ONLY = new ThreadLocal<>();
    final AtomicLong lookups = new AtomicLong();

    public RoutingDs() {
        setTargetDataSources(new HashMap<>());
        setLenientFallback(false);
    }

    @Override
    protected Object determineCurrentLookupKey() {
        lookups.incrementAndGet();
        if (!ready) {
            throw new NotInitializedException();
        }
        Boolean hint = BEGIN_READ_ONLY.get();
        boolean readOnly = hint != null ? hint : TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        return readOnly ? "r" : "w";
    }

    public void activate(Map<Object, DataSource> t) {
        setTargetDataSources(new HashMap<>(t));
        afterPropertiesSet();
        targets = t;
        ready = true;
    }

    public boolean isReady() {
        return ready;
    }

    public Map<Object, DataSource> targets() {
        return targets;
    }
}
