package com.planloom.config;

import com.baomidou.mybatisplus.core.incrementer.DefaultIdentifierGenerator;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import javax.sql.DataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;

/**
 * 配置规划空间数据源及主键生成。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration
public class PersistenceConfig {
    @Bean
    DataSourceTransactionManager transactionManager(DataSource dataSource) {
        DataSourceTransactionManager manager = new DataSourceTransactionManager(dataSource);
        // SQLite 的 COMMIT 被拒绝时，显式回滚仍打开的事务后再归还连接。
        manager.setRollbackOnCommitFailure(true);
        return manager;
    }

    @Bean
    IdentifierGenerator identifierGenerator() {
        return new DefaultIdentifierGenerator(1, 1);
    }

}
