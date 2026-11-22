package com.planloom.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 将受支持的 Web 页面路径转发给前端单页应用。
 *
 * @author silas
 * @since 2026-11-20
 */
@Controller
public class WebRoutes {
    /**
     * 将直接访问的前端页面路径交给单页应用的路由处理。
     *
     * @return 转发至前端入口文件的视图指令
     */
    @GetMapping({"/", "/setup", "/welcome", "/schedule", "/settings", "/day", "/day/{*path}", "/goals", "/goals/",
        "/goals/{goalId}", "/tasks", "/tasks/", "/tasks/{taskId}", "/rules", "/rules/", "/stats", "/stats/"})
    public String application() {
        return "forward:/index.html";
    }
}
