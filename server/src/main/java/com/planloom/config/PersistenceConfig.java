package com.planloom.config;

import com.baomidou.mybatisplus.annotation.DbType;
import com.baomidou.mybatisplus.core.incrementer.DefaultIdentifierGenerator;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.OptimisticLockerInnerInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.PaginationInnerInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;

/**
 * 配置事务感知的数据源路由、主键生成及 MyBatis-Plus 分页与乐观锁。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration
public class PersistenceConfig {
    @Bean
    RoutingDataSource dataSource() {
        return new RoutingDataSource();
    }

    @Bean
    DataSourceTransactionManager transactionManager(RoutingDataSource dataSource) {
        DataSourceTransactionManager manager = new DataSourceTransactionManager(dataSource) {
            @Override
            protected void doBegin(Object transaction, TransactionDefinition definition) {
                RoutingDataSource.beginTransaction(definition.isReadOnly(),
                    () -> super.doBegin(transaction, definition));
            }
        };
        // SQLite 的 COMMIT 被拒绝时，显式回滚仍打开的事务后再归还连接。
        manager.setRollbackOnCommitFailure(true);
        return manager;
    }

    @Bean
    IdentifierGenerator identifierGenerator() {
        return new DefaultIdentifierGenerator(1, 1);
    }

    @Bean
    MybatisPlusInterceptor mybatisPlusInterceptor() {
        MybatisPlusInterceptor interceptor = new MybatisPlusInterceptor();
        interceptor.addInnerInterceptor(new OptimisticLockerInnerInterceptor());
        interceptor.addInnerInterceptor(new PaginationInnerInterceptor(DbType.SQLITE));
        return interceptor;
    }
}
