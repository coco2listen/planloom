package com.planloom.config;

import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.Problems;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.servlet.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.PathContainer.PathSegment;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ServletRequestPathUtils;
import tools.jackson.databind.json.JsonMapper;

@Configuration(proxyBeanMethods = false)
public class SecurityConfig {
    public static boolean isMcp(HttpServletRequest request) {
        return false;
    }

    @Bean
    WebServerFactoryCustomizer<ConfigurableServletWebServerFactory> loopbackListener() {
        return factory -> factory.setAddress(InetAddress.ofLiteral("127.0.0.1"));
    }

    @Bean
    OncePerRequestFilter localRequestFilter(JsonMapper mapper) {
        return new LocalRequestFilter(mapper);
    }

    @RequiredArgsConstructor
    private static final class LocalRequestFilter extends OncePerRequestFilter {
        private final JsonMapper mapper;

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

            String method = request.getMethod();
            boolean head = "HEAD".equals(method);
            boolean read = "GET".equals(method) || head;
            boolean health = read && "/api/health".equals(request.getRequestURI());
            boolean api = ServletRequestPathUtils.parseAndCache(request).pathWithinApplication().elements().stream()
                .filter(PathSegment.class::isInstance)
                .map(PathSegment.class::cast)
                .findFirst().map(segment -> "api".equals(segment.valueToMatch())).orElse(false);
            boolean needsHeader = !health && (!read || api);
            boolean validRequest = !needsHeader || "1".equals(request.getHeader("X-Planloom-Request"));
            if (validHost(request) && validRequest) {
                chain.doFilter(request, response);
                return;
            }

            response.setStatus(HttpStatus.FORBIDDEN.value());
            response.setContentType(Problems.PROBLEM_JSON.toString());
            response.setCharacterEncoding("UTF-8");
            if (!head) {
                mapper.writeValue(response.getOutputStream(),
                    Problems.of(HttpStatus.FORBIDDEN, ProblemCode.REQUEST_REJECTED, "本机请求校验失败"));
            }
        }

        private static boolean validHost(HttpServletRequest request) {
            String host = request.getHeader("Host");
            if (host == null) {
                return false;
            }
            int port = request.getLocalPort();
            return ("localhost:" + port).equalsIgnoreCase(host) || ("127.0.0.1:" + port).equals(host)
                || port == 80 && ("localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host));
        }
    }
}
