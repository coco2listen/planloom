package com.planloom.config;

import java.lang.reflect.Method;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.webmvc.autoconfigure.WebMvcRegistrations;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

@Controller
public class WebRoutes {
    @Bean
    static WebMvcRegistrations generatedApiRoutes() {
        return new WebMvcRegistrations() {
            @Override
            public RequestMappingHandlerMapping getRequestMappingHandlerMapping() {
                return new RequestMappingHandlerMapping() {
                    @Override
                    protected @Nullable RequestMappingInfo getMappingForMethod(Method method, Class<?> handlerType) {
                        // 完整契约包含后续切片。只注册 Controller 已覆写的 operation。
                        if (method.isDefault() && method.getDeclaringClass().getPackageName().equals("com.planloom.generated.api")) {
                            return null;
                        }
                        return super.getMappingForMethod(method, handlerType);
                    }
                };
            }
        };
    }

    @GetMapping({"/", "/setup", "/schedule", "/settings", "/day", "/day/{*path}"})
    public String application() {
        return "forward:/index.html";
    }
}
