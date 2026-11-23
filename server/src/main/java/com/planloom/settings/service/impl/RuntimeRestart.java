package com.planloom.settings.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 确认本地服务进程归属，并在 HTTP 响应后执行一次重启。
 *
 * @author silas
 * @since 2026-11-23
 */
@Slf4j
@Component
@RequiredArgsConstructor
class RuntimeRestart {
    /** 交接进程先等待确认，再等待旧进程退场且无进程占用原监听地址。 */
    private static final String HANDOFF = """
        trap '' HUP
        printf 1
        read -r -t 10 accept && [ "$accept" = 1 ] || exit 1
        old_pid=$1
        port=$2
        shift 2

        exec 1>&2
        deadline=$((SECONDS + 45))
        while [ "$SECONDS" -lt "$deadline" ]; do
            case "$(/bin/ps -p "$old_pid" -o state=)" in
                ''|Z*)
                    if ! /usr/bin/nc -z -w 1 127.0.0.1 "$port" >/dev/null 2>&1; then
                        exec "$@" </dev/null
                    fi
                    ;;
            esac
            /bin/sleep 0.1
        done
        echo '等待旧 Planloom 进程退出或释放端口超时。' >&2
        exit 1
        """;

    private final LaunchConfiguration launch;
    private final LocalEnvironment environment;
    private Runnable prepared;

    synchronized Runnable prepare() {
        if (prepared != null) {
            return prepared;
        }
        try {
            String target = launch.restartTarget();
            Process handoff = target == null ? prepareUnmanaged() : null;
            AtomicBoolean started = new AtomicBoolean();
            prepared = () -> {
                if (started.compareAndSet(false, true)) {
                    Thread.ofPlatform().name("planloom-restart").start(() -> restart(target, handoff));
                }
            };
            return prepared;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw rejected(e);
        } catch (IOException | TimeoutException e) {
            throw rejected(e);
        }
    }

    private Process prepareUnmanaged() throws IOException, InterruptedException, TimeoutException {
        ProcessHandle current = ProcessHandle.current();
        ProcessHandle.Info info = current.info();
        Path java = Path.of(info.command().orElseThrow(() -> new IOException("无法读取当前进程的可执行文件")));
        List<String> arguments = List.of(info.arguments().orElseThrow(() -> new IOException("无法读取当前进程的启动参数")));
        Path workingDirectory = Path.of(System.getProperty("user.dir"));
        validateCommand(java, workingDirectory, arguments);

        Path logs = Files.createDirectories(environment.logDirectory());
        List<String> command = new ArrayList<>(List.of("/bin/sh", "-c", HANDOFF, "planloom-restart",
            Long.toString(current.pid()), Integer.toString(environment.port()), java.toString()));
        command.addAll(arguments);
        Process handoff = new ProcessBuilder(command)
            .redirectError(ProcessBuilder.Redirect.appendTo(logs.resolve("restart.log").toFile()))
            .start();
        boolean ready = false;
        try {
            InputStream output = handoff.getInputStream();
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
            while (output.available() == 0 && handoff.isAlive() && System.nanoTime() < deadline) {
                Thread.sleep(10);
            }
            ready = output.available() > 0 && output.read() == '1';
            if (!ready) {
                throw new TimeoutException("进程交接未就绪");
            }
            return handoff;
        } finally {
            if (!ready) {
                handoff.destroyForcibly();
            }
        }
    }

    private static void validateCommand(Path java, Path directory, List<String> arguments) throws IOException {
        if (!Files.isExecutable(java) || arguments.isEmpty()) {
            throw new IOException("当前进程的启动命令无法重用");
        }
        int jar = arguments.indexOf("-jar");
        if (jar >= 0) {
            boolean readable =
                jar + 1 < arguments.size() && Files.isReadable(directory.resolve(arguments.get(jar + 1)));
            if (!readable) {
                throw new IOException("当前服务程序无法重新读取");
            }
        }
    }

    private void restart(String target, Process handoff) {
        try {
            if (target != null) {
                launch.kickstart(target);
                return;
            }
            try (OutputStream input = handoff.getOutputStream()) {
                input.write(new byte[] {'1', '\n'});
            }
            // 在请求线程之外触发 JVM 的 Spring Boot 关闭钩子。
            Runtime.getRuntime().exit(0);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            reset(e);
        } catch (IOException | TimeoutException e) {
            if (handoff != null) {
                handoff.destroy();
            }
            reset(e);
        }
    }

    private synchronized void reset(Exception e) {
        log.warn("执行本地服务重启失败", e);
        prepared = null;
    }

    private static BusinessException rejected(Exception e) {
        log.warn("无法准备本地服务重启", e);
        return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.SERVICE_RESTART_FAILED,
            "无法准备本地服务重启。");
    }
}
