package com.planloom;

import org.apache.ibatis.annotations.Mapper;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 启动 Planloom 的 Spring Boot 本地服务。
 *
 * @author silas
 * @since 2026-11-20
 */
@SpringBootApplication
@EnableScheduling
@MapperScan(basePackageClasses = PlanloomApplication.class, annotationClass = Mapper.class)
public class PlanloomApplication {
    public static void main(String[] args) {
        SpringApplication.run(PlanloomApplication.class, args);
    }
}
