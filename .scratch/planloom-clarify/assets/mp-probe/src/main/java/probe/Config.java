package probe;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.OptimisticLockerInnerInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class Config {
    @Bean
    public RoutingDs dataSource() {
        return new RoutingDs();
    }

    @Bean
    public org.springframework.jdbc.datasource.DataSourceTransactionManager transactionManager(javax.sql.DataSource ds) {
        return new org.springframework.jdbc.datasource.DataSourceTransactionManager(ds) {
            @Override
            protected void doBegin(Object transaction, org.springframework.transaction.TransactionDefinition def) {
                RoutingDs.BEGIN_READ_ONLY.set(def.isReadOnly());
                try {
                    super.doBegin(transaction, def);
                } finally {
                    RoutingDs.BEGIN_READ_ONLY.remove();
                }
            }
        };
    }

    /** 对照方案：延迟取连接，使事务只读标志在路由时已就位。 */
    @Bean
    @org.springframework.context.annotation.Primary
    @org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name = "probe.lazy", havingValue = "true")
    public javax.sql.DataSource lazyDataSource(RoutingDs routing) {
        return new org.springframework.jdbc.datasource.LazyConnectionDataSourceProxy(routing);
    }

    @Bean
    public MybatisPlusInterceptor mybatisPlusInterceptor() {
        MybatisPlusInterceptor i = new MybatisPlusInterceptor();
        i.addInnerInterceptor(new OptimisticLockerInnerInterceptor());
        i.addInnerInterceptor(new PaginationInnerInterceptor(DbType.SQLITE));
        return i;
    }

}
