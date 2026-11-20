package com.planloom.config;

import com.planloom.common.exception.Problems;
import com.planloom.generated.model.Problem;
import com.planloom.generated.model.ProblemCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.preauth.PreAuthenticatedAuthenticationToken;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/** 探针：MCP Bearer 与 Web CSRF 两个渠道；无效令牌不回退为 Web。 */
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain chain(HttpSecurity http, JsonMapper mapper, @Value("${probe.mcp-token:probe-token}") String token) throws Exception {
        AccessDeniedHandler denied = (req, res, ex) -> write(mapper, res, Problems.of(HttpStatus.FORBIDDEN,
                ex instanceof CsrfException ? ProblemCode.REQUEST_REJECTED : ProblemCode.CHANNEL_FORBIDDEN, "请求被拒绝"));
        http
                .csrf(c -> c.spa().ignoringRequestMatchers(r -> r.getHeader("Authorization") != null))
                .addFilterBefore(new ChannelFilter(mapper, token), BasicAuthenticationFilter.class)
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, "/api/goals/*/archive").hasRole("WEB")
                        .anyRequest().permitAll())
                .exceptionHandling(e -> e.accessDeniedHandler(denied)
                        .authenticationEntryPoint((req, res, ex) -> write(mapper, res,
                                Problems.of(HttpStatus.FORBIDDEN, ProblemCode.CHANNEL_FORBIDDEN, "请求被拒绝"))));
        return http.build();
    }

    static void write(JsonMapper mapper, HttpServletResponse res, Problem p) throws IOException {
        res.setStatus(p.getStatus());
        res.setContentType(Problems.PROBLEM_JSON.toString());
        res.setCharacterEncoding("UTF-8");
        mapper.writeValue(res.getOutputStream(), p);
    }

    static final class ChannelFilter extends OncePerRequestFilter {
        private final JsonMapper mapper;
        private final String token;

        ChannelFilter(JsonMapper mapper, String token) {
            this.mapper = mapper;
            this.token = token;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws IOException, jakarta.servlet.ServletException {
            String auth = req.getHeader("Authorization");
            if (auth == null) {
                SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken("web", "web", AuthorityUtils.createAuthorityList("ROLE_WEB")));
            } else if (auth.equals("Bearer " + token)) {
                SecurityContextHolder.getContext().setAuthentication(new PreAuthenticatedAuthenticationToken("mcp", null, AuthorityUtils.createAuthorityList("ROLE_MCP")));
            } else {
                write(mapper, res, Problems.of(HttpStatus.FORBIDDEN, ProblemCode.REQUEST_REJECTED, "MCP 令牌无效"));
                return;
            }
            chain.doFilter(req, res);
        }
    }
}
