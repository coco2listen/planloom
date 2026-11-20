package com.planloom.config;

import java.lang.reflect.Method;
import java.util.Arrays;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.webmvc.autoconfigure.WebMvcRegistrations;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * 在 Spring MVC 注册 API 路由时统一声明请求与响应的媒体类型。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration(proxyBeanMethods = false)
public class ApiMediaTypesConfig implements WebMvcRegistrations {
    @Override
    public RequestMappingHandlerMapping getRequestMappingHandlerMapping() {
        return new ApiMediaTypesHandlerMapping();
    }

    /**
     * 在 API 上保留显式媒体类型约束，避免消息转换器额外接受其他 {@code +json} 类型。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static final class ApiMediaTypesHandlerMapping extends RequestMappingHandlerMapping {
        /** 区分业务 API 与 Web 页面路由。 */
        private static final String API_PATH_PREFIX = "/api/";

        @Override
        protected @Nullable RequestMappingInfo getMappingForMethod(Method method, Class<?> handlerType) {
            RequestMappingInfo mapping = super.getMappingForMethod(method, handlerType);
            if (mapping == null
                || !mapping.getPatternValues().stream().allMatch(path -> path.startsWith(API_PATH_PREFIX))) {
                return mapping;
            }

            RequestMappingInfo.Builder apiMapping = mapping.mutate()
                .produces(MediaType.APPLICATION_JSON_VALUE, MediaType.APPLICATION_PROBLEM_JSON_VALUE);
            boolean hasRequestBody = Arrays.stream(method.getParameters())
                .anyMatch(parameter -> parameter.isAnnotationPresent(RequestBody.class));
            if (hasRequestBody) {
                apiMapping.consumes(MediaType.APPLICATION_JSON_VALUE);
            }
            return apiMapping.build();
        }
    }
}
