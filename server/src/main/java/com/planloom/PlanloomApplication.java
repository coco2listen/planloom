package com.planloom;

import cn.hutool.extra.spring.EnableSpringUtil;
import org.apache.ibatis.annotations.Mapper;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableSpringUtil
@MapperScan(basePackageClasses = PlanloomApplication.class, annotationClass = Mapper.class)
public class PlanloomApplication {
    public static void main(String[] args) {
        SpringApplication.run(PlanloomApplication.class, args);
    }
}
