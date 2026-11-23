package com.planloom.settings.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 发送重启请求的响应后才执行已准备好的进程交接。
 *
 * @author silas
 * @since 2026-11-23
 */
@Component
class RestartResponse implements WebMvcConfigurer, HandlerInterceptor {
    /** 重启接口的路径。 */
    static final String PATH = "/settings/runtime/restart";
    /** 由 Controller 交给响应完成回调的动作。 */
    static final String ACTION = RestartResponse.class.getName() + ".action";

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api" + PATH);
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
        Object handler, Exception error) throws Exception {
        if (error == null && response.getStatus() == HttpServletResponse.SC_OK
            && request.getAttribute(ACTION) instanceof Runnable action) {
            try {
                // 结束响应体，确保 launchd 结束本进程前已发送完整的 JSON。
                response.getOutputStream().close();
            } finally {
                action.run();
            }
        }
    }
}
