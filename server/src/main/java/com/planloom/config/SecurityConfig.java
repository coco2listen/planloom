package com.planloom.config;

import com.planloom.common.exception.Problem;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.Problems;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.PathContainer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import tools.jackson.databind.json.JsonMapper;

/**
 * 轮换 MCP 令牌，按 Spring MVC 路由、调用渠道和同源规则配置本地请求防护。
 *
 * @author silas
 * @since 2026-11-20
 */
@Configuration
public class SecurityConfig {
    /** 保存已校验 MCP 渠道标志的请求属性名。 */
    private static final String MCP_CHANNEL = SecurityConfig.class.getName() + ".MCP";
    /** 适用只读 Web 请求同源判断的 HTTP 方法。 */
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    public static boolean isMcp(HttpServletRequest request) {
        return Boolean.TRUE.equals(request.getAttribute(MCP_CHANNEL));
    }

    @Bean
    SecurityFilterChain chain(
        HttpSecurity http,
        JsonMapper mapper,
        LocalEnvironment environment,
        WorkspaceDataSource workspaceDataSource,
        @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping mappings) throws Exception {
        byte[] randomBytes = new byte[32];
        new SecureRandom().nextBytes(randomBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        LocalEnvironment.writeAtomically(environment.home().resolve("mcp-token"),
            (token + "\n").getBytes(StandardCharsets.US_ASCII));

        return http
            .csrf(c -> c.spa().ignoringRequestMatchers(SecurityConfig::isMcp))
            .requestCache(c -> c.disable())
            .addFilterBefore(
                new LocalRequestFilter(mapper, environment.port(), token, operations(mappings), workspaceDataSource),
                CsrfFilter.class)
            .addFilterAfter(new WorkspaceProcessFilter(mapper), CsrfFilter.class)
            .exceptionHandling(e -> e.accessDeniedHandler((req, res, ex) -> reject(mapper, res)))
            .authorizeHttpRequests(a -> a.anyRequest().permitAll())
            .build();
    }

    private static List<Operation> operations(RequestMappingHandlerMapping mappings) {
        List<Operation> operations = new ArrayList<>();
        mappings.getHandlerMethods().forEach((mapping, handler) -> {
            McpTool tool = handler.getMethodAnnotation(McpTool.class);
            boolean web = tool == null || !tool.mcpOnly();
            boolean mcp = tool != null;
            Set<RequestMethod> methods = mapping.getMethodsCondition().getMethods();
            for (String path : mapping.getPatternValues()) {
                PathPattern pattern = PathPatternParser.defaultInstance.parse(path);
                operations.add(new Operation(methods, pattern, web, mcp));
            }
        });
        return List.copyOf(operations);
    }

    /**
     * 从 Spring MVC 提取的路由匹配条件与 Web、MCP 调用权限。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Operation(Set<RequestMethod> methods, PathPattern pattern, boolean web, boolean mcp) {
        private boolean matches(RequestMethod method, PathContainer path) {
            boolean methodMatches = methods.isEmpty()
                ? method != RequestMethod.OPTIONS
                : method != null && (methods.contains(method)
                    || method == RequestMethod.HEAD && methods.contains(RequestMethod.GET));
            return methodMatches && pattern.matches(path);
        }
    }

    private static void reject(JsonMapper mapper, HttpServletResponse response) throws IOException {
        write(mapper, response, Problems.of(HttpStatus.FORBIDDEN, ProblemCode.REQUEST_REJECTED, "请求来源或凭据校验失败"));
    }

    private static void write(JsonMapper mapper, HttpServletResponse response, Problem problem) throws IOException {
        response.setStatus(problem.getStatus());
        response.setContentType(Problems.PROBLEM_JSON.toString());
        response.setCharacterEncoding("UTF-8");
        mapper.writeValue(response.getOutputStream(), problem);
    }

    /**
     * 防止旧 Web 页面在健康轮询发现新进程前，把请求发到另一个规划空间。
     *
     * @author silas
     * @since 2026-11-26
     */
    private static final class WorkspaceProcessFilter extends OncePerRequestFilter {
        private final String servicePid = Long.toString(ProcessHandle.current().pid());
        private final JsonMapper mapper;

        WorkspaceProcessFilter(JsonMapper mapper) {
            this.mapper = mapper;
        }

        @Override
        protected boolean shouldNotFilter(HttpServletRequest request) {
            String path = request.getServletPath();
            // 模板保存沿用自己的进程与版本冲突响应。
            return !path.startsWith("/api/") || isMcp(request)
                || path.equals("/api/schedule/template") && !SAFE_METHODS.contains(request.getMethod());
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filter)
            throws ServletException, IOException {
            String expectedPid = request.getHeader("X-Planloom-Service-Pid");
            if (expectedPid != null && !servicePid.equals(expectedPid)) {
                write(mapper, response, Problems.of(HttpStatus.CONFLICT, ProblemCode.SERVICE_PROCESS_CHANGED,
                    "服务进程已更换，请核实规划空间后再操作。"));
                return;
            }
            filter.doFilter(request, response);
        }
    }

    /**
     * 在 CSRF 检查前校验本机请求来源、MCP 凭据、调用渠道与数据库可用性。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static final class LocalRequestFilter extends OncePerRequestFilter {
        /** 数据库降级时仍可用的本机服务路由。 */
        private static final Set<String> DEGRADED_ROUTES = Set.of(
            "/api/app-shell", "/api/break-timers/chime", "/api/time-zones", "/api/integrations",
            "/api/integrations/install",
            "/api/settings/runtime", "/api/settings/runtime/launch-mode", "/api/settings/runtime/restart",
            "/api/settings/planning-space", "/api/settings/planning-space/relocation");
        /** 浏览器直接导航时可提交的 Fetch Metadata 来源值。 */
        private static final String DIRECT_NAVIGATION = "none";
        private final JsonMapper mapper;
        private final Set<String> allowedAuthorities;
        private final byte[] authorization;
        private final List<Operation> operations;
        private final WorkspaceDataSource workspaceDataSource;

        LocalRequestFilter(JsonMapper mapper, int port, String token, List<Operation> operations,
            WorkspaceDataSource workspaceDataSource) {
            this.mapper = mapper;
            allowedAuthorities = port == 80 ? Set.of("localhost", "127.0.0.1", "localhost:80", "127.0.0.1:80")
                : Set.of("localhost:" + port, "127.0.0.1:" + port);
            authorization = ("Bearer " + token).getBytes(StandardCharsets.US_ASCII);
            this.operations = operations;
            this.workspaceDataSource = workspaceDataSource;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filter)
            throws ServletException, IOException {
            String host = request.getHeader("Host");
            if (host == null || !allowedAuthorities.contains(host.toLowerCase(java.util.Locale.ROOT))) {
                reject(mapper, response);
                return;
            }
            String auth = request.getHeader("Authorization");
            boolean mcp = auth != null;
            if (auth != null && !MessageDigest.isEqual(authorization, auth.getBytes(StandardCharsets.UTF_8))) {
                response.setHeader("WWW-Authenticate", "Bearer");
                write(
                    mapper,
                    response,
                    Problems.of(HttpStatus.UNAUTHORIZED, ProblemCode.MCP_TOKEN_INVALID, "MCP 令牌无效"));
                return;
            }
            request.setAttribute(MCP_CHANNEL, mcp);

            String uri = request.getServletPath();
            String method = request.getMethod();
            boolean healthRead = uri.equals("/api/health") && (method.equals("GET") || method.equals("HEAD"));
            boolean api = uri.startsWith("/api/");
            String origin = request.getHeader("Origin");
            String site = request.getHeader("Sec-Fetch-Site");
            boolean sameOrigin = ("http://" + host).equalsIgnoreCase(origin);
            boolean sameSiteHeader = "same-origin".equals(site);
            boolean foreignOrigin = origin != null && !sameOrigin;
            boolean foreignSite = site != null && !sameSiteHeader && !DIRECT_NAVIGATION.equals(site);
            boolean requiresOrigin = api && !mcp && !SAFE_METHODS.contains(method);
            boolean missingOrigin = api && !mcp && !sameOrigin && (requiresOrigin || !sameSiteHeader);
            boolean rejectedOrigin = foreignOrigin || foreignSite || missingOrigin;
            if (!healthRead && rejectedOrigin) {
                reject(mapper, response);
                return;
            }
            if (api) {
                PathContainer path = PathContainer.parsePath(uri);
                RequestMethod requestMethod = RequestMethod.resolve(method);
                Optional<Operation> operation = operations.stream()
                    .filter(o -> o.matches(requestMethod, path))
                    .max((left, right) -> -PathPattern.SPECIFICITY_COMPARATOR.compare(left.pattern(), right.pattern()));
                if (operation.isPresent() && (mcp ? !operation.get().mcp() : !operation.get().web())) {
                    write(
                        mapper,
                        response,
                        Problems.of(HttpStatus.FORBIDDEN, ProblemCode.CHANNEL_FORBIDDEN, "当前渠道不允许此操作"));
                    return;
                }
                if (operation.isPresent() && !healthRead && !DEGRADED_ROUTES.contains(uri)
                    && !workspaceDataSource.available()) {
                    write(
                        mapper,
                        response,
                        Problems.of(HttpStatus.SERVICE_UNAVAILABLE, ProblemCode.SERVICE_UNAVAILABLE, "规划空间数据库不可用"));
                    return;
                }
            }
            filter.doFilter(request, response);
        }
    }
}
