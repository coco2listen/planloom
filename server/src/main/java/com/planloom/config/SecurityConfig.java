package com.planloom.config;

import com.planloom.common.exception.Problem;
import com.planloom.common.exception.ProblemCode;
import com.planloom.common.exception.Problems;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.PathContainer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import tools.jackson.databind.json.JsonMapper;

@Configuration
public class SecurityConfig {
    private static final String MCP_CHANNEL = SecurityConfig.class.getName() + ".MCP";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    public static boolean isMcp(HttpServletRequest request) {
        return Boolean.TRUE.equals(request.getAttribute(MCP_CHANNEL));
    }

    @Bean
    SecurityFilterChain chain(HttpSecurity http, JsonMapper mapper, LocalEnvironment environment,
                              RoutingDataSource routing) throws Exception {
        byte[] randomBytes = new byte[32];
        new SecureRandom().nextBytes(randomBytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        LocalEnvironment.writeAtomically(environment.home().resolve("mcp-token"), (token + "\n").getBytes(StandardCharsets.US_ASCII));

        return http
                .csrf(c -> c.spa().ignoringRequestMatchers(SecurityConfig::isMcp))
                .requestCache(c -> c.disable())
                .addFilterBefore(new LocalRequestFilter(mapper, environment.port(), token, operations(), routing), CsrfFilter.class)
                .exceptionHandling(e -> e.accessDeniedHandler((req, res, ex) -> reject(mapper, res)))
                .authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .build();
    }

    private static List<Operation> operations() throws IOException {
        Yaml yaml = new Yaml(new SafeConstructor(new LoaderOptions()));
        try (InputStream input = new ClassPathResource("openapi.yaml").getInputStream()) {
            Map<?, ?> contract = yaml.load(input);
            ArrayList<Operation> operations = new ArrayList<>();
            ((Map<?, ?>) contract.get("paths")).forEach((path, methods) -> {
                PathPattern pattern = PathPatternParser.defaultInstance.parse(path.toString());
                ((Map<?, ?>) methods).forEach((method, spec) -> {
                    if (spec instanceof Map<?, ?> entry && entry.get("security") instanceof List<?> security) {
                        boolean mcp = security.stream().anyMatch(channel -> ((Map<?, ?>) channel).containsKey("mcpBearer"));
                        boolean web = security.stream().anyMatch(channel -> ((Map<?, ?>) channel).isEmpty() || ((Map<?, ?>) channel).containsKey("csrfHeader"));
                        operations.add(new Operation(
                                method.toString().toUpperCase(java.util.Locale.ROOT),
                                pattern,
                                web,
                                mcp));
                    }
                });
            });
            return List.copyOf(operations);
        }
    }

    private record Operation(String method, PathPattern pattern, boolean web, boolean mcp) {}

    private static void reject(JsonMapper mapper, HttpServletResponse response) throws IOException {
        write(mapper, response, Problems.of(HttpStatus.FORBIDDEN, ProblemCode.REQUEST_REJECTED, "请求来源或凭据校验失败"));
    }

    private static void write(JsonMapper mapper, HttpServletResponse response, Problem problem) throws IOException {
        response.setStatus(problem.getStatus());
        response.setContentType(Problems.PROBLEM_JSON.toString());
        response.setCharacterEncoding("UTF-8");
        mapper.writeValue(response.getOutputStream(), problem);
    }

    private static final class LocalRequestFilter extends OncePerRequestFilter {
        private static final Set<String> BEFORE_SETUP = Set.of("/api/app-shell", "/api/time-zones");
        private final JsonMapper mapper;
        private final Set<String> allowedAuthorities;
        private final byte[] authorization;
        private final List<Operation> operations;
        private final RoutingDataSource routing;

        LocalRequestFilter(JsonMapper mapper, int port, String token, List<Operation> operations, RoutingDataSource routing) {
            this.mapper = mapper;
            allowedAuthorities = port == 80 ? Set.of("localhost", "127.0.0.1", "localhost:80", "127.0.0.1:80")
                    : Set.of("localhost:" + port, "127.0.0.1:" + port);
            authorization = ("Bearer " + token).getBytes(StandardCharsets.US_ASCII);
            this.operations = operations;
            this.routing = routing;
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
            if (mcp && !MessageDigest.isEqual(authorization, auth.getBytes(StandardCharsets.UTF_8))) {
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
            if (uri.equals("/api/health") && (method.equals("GET") || method.equals("HEAD"))) {
                filter.doFilter(request, response);
                return;
            }
            boolean api = uri.startsWith("/api/");
            String origin = request.getHeader("Origin");
            String site = request.getHeader("Sec-Fetch-Site");
            boolean sameOrigin = ("http://" + host).equalsIgnoreCase(origin);
            boolean sameSiteHeader = "same-origin".equals(site);
            if (origin != null && !sameOrigin || site != null && !sameSiteHeader && !"none".equals(site)
                    || api && !mcp && (!SAFE_METHODS.contains(method) ? !sameOrigin : !sameOrigin && !sameSiteHeader)) {
                reject(mapper, response);
                return;
            }
            if (api) {
                PathContainer path = PathContainer.parsePath(uri);
                Optional<Operation> operation = operations.stream()
                        .filter(o -> (o.method().equals(method) || method.equals("HEAD") && o.method().equals("GET"))
                                && o.pattern().matches(path))
                        .max((left, right) -> -PathPattern.SPECIFICITY_COMPARATOR.compare(left.pattern(), right.pattern()));
                if (operation.isPresent() && (mcp ? !operation.get().mcp() : !operation.get().web())) {
                    write(
                            mapper,
                            response,
                            Problems.of(HttpStatus.FORBIDDEN, ProblemCode.CHANNEL_FORBIDDEN, "当前渠道不允许此操作"));
                    return;
                }
                if (!routing.isReady() && !BEFORE_SETUP.contains(uri) && !uri.equals("/api/setup") && !uri.startsWith("/api/setup/")) {
                    write(
                            mapper,
                            response,
                            Problems.of(HttpStatus.CONFLICT, ProblemCode.NOT_INITIALIZED, "请先初始化规划空间"));
                    return;
                }
            }
            filter.doFilter(request, response);
        }
    }
}
