package com.planloom.config;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 声明 Controller 方法可通过 MCP 令牌调用，并指定对应的工具名。
 *
 * @author silas
 * @since 2026-11-20
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface McpTool {

    /**
     * 将当前路由关联到一个 MCP 工具。
     *
     * @return 对应的 MCP 工具名
     */
    String value();

    /**
     * 指定该路由是否对 Web 渠道开放。
     *
     * @return 是否仅允许 MCP 渠道调用
     */
    boolean mcpOnly() default false;
}
