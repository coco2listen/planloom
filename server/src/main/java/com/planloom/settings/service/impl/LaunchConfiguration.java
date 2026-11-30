package com.planloom.settings.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.LaunchModeFailure;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.settings.model.dto.UpdateLaunchModeDTO;
import com.planloom.settings.model.enums.LaunchMode;
import com.planloom.settings.model.vo.RuntimeStatusVO;
import com.planloom.settings.model.vo.RuntimeStatusVO.LastExitVO;
import com.planloom.settings.model.vo.RuntimeStatusVO.LaunchModeIssueVO;
import com.planloom.setup.model.enums.LocalPath;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;
import java.nio.file.AccessDeniedException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 观察本机 launchd 作业并管理 Planloom 下次登录使用的 plist。
 *
 * @author silas
 * @since 2026-11-21
 */
@Slf4j
@Component
class LaunchConfiguration {
    private static final String NORMAL_LABEL = "com.planloom.local";
    private static final String MISSING_JOB = "Could not find service";
    private static final String MANAGED = "MANAGED";
    private static final int COMMAND_TIMEOUT_SECONDS = 2;
    /** 持锁子进程成功取得锁后发出的单字节信号。 */
    private static final int LOCK_ACQUIRED = '1';
    private static final String STOP_FILE = "runtime-last-normal-stop";
    private static final Set<String> PLIST_KEYS = Set.of("Label", "RunAtLoad", "ProgramArguments",
        "WorkingDirectory", "StandardOutPath", "StandardErrorPath", "EnvironmentVariables");
    private static final Pattern UID = Pattern.compile("gui/(\\d+)");

    private final LocalEnvironment environment;
    private final JsonMapper mapper;
    private final Path userHome;
    private final Path manual;
    private final Path automatic;
    private final Path jar;
    private final String label;
    private volatile boolean started;
    private final long pid = ProcessHandle.current().pid();
    private final Instant startedAt = ProcessHandle.current().info().startInstant()
        .orElseGet(() -> Instant.ofEpochMilli(ManagementFactory.getRuntimeMXBean().getStartTime()));

    LaunchConfiguration(LocalEnvironment environment, JsonMapper mapper) {
        this.environment = environment;
        this.mapper = mapper;
        this.userHome = Path.of(System.getProperty("user.home"));
        Path app = environment.home();
        this.label = environment.isolated() ? "com.planloom.test." + digest(app) : NORMAL_LABEL;
        this.manual = app.resolve(label + ".plist");
        this.automatic =
            (environment.isolated() ? app.resolve("LaunchAgents") : userHome.resolve("Library/LaunchAgents"))
                .resolve(label + ".plist");
        this.jar = app.resolve("server.jar");
    }

    synchronized RuntimeStatusVO status() {
        return read().status();
    }

    @SuppressWarnings("try")
    synchronized RuntimeStatusVO update(UpdateLaunchModeDTO body) {
        LaunchMode target = LaunchMode.valueOf(body.mode().name());
        Path path = target == LaunchMode.LOGIN ? automatic : manual;
        try (OutputStream lock = acquireRuntimeLock()) {
            Readback basis = read();
            LaunchMode actual = basis.status().launchMode();
            if (actual == target) {
                return basis.status();
            }
            if (actual == LaunchMode.UNKNOWN) {
                throw failure(basis.failure(), path, actual);
            }
            if (!actual.name().equals(body.expectedMode().name())) {
                throw new BusinessException(HttpStatus.CONFLICT, ProblemCode.LAUNCH_MODE_CHANGED, "启动方式已变化，请重新选择。",
                    problem -> problem.setActualLaunchMode(actual));
            }
            try {
                write(target);
                if (target == LaunchMode.LOGIN && actual == LaunchMode.UNRECOGNIZED) {
                    enableLogin();
                }
            } catch (IOException e) {
                Path affected = e instanceof FileSystemException fileError
                    && automatic.toString().equals(fileError.getFile()) ? automatic : path;
                log.warn("无法更新 Planloom 的启动配置 {}", affected, e);
                throw failure(e instanceof AccessDeniedException ? "PERMISSION_DENIED" : "WRITE_FAILED",
                    affected, read().status().launchMode());
            } catch (TimeoutException e) {
                throw failure("TIMEOUT", path, read().status().launchMode());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw failure("TIMEOUT", path, LaunchMode.UNKNOWN);
            }
            Readback observed = read();
            if (observed.status().launchMode() != target) {
                throw failure(observed.failure(), path, observed.status().launchMode());
            }
            return observed.status();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw failure("TIMEOUT", path, LaunchMode.UNKNOWN);
        } catch (IOException e) {
            log.warn("无法获取 Planloom 运行配置锁", e);
            throw failure("WRITE_FAILED", path, read().status().launchMode());
        }
    }

    private OutputStream acquireRuntimeLock() throws IOException, InterruptedException {
        Path file = environment.home().resolve(".runtime.lock");
        Process holder = new ProcessBuilder("/usr/bin/lockf", "-k", "-s", "-t", "1", file.toString(),
            "/bin/sh", "-c", "printf 1; exec /bin/cat >/dev/null")
            .redirectError(ProcessBuilder.Redirect.DISCARD).start();
        return awaitRuntimeLock(holder);
    }

    static OutputStream awaitRuntimeLock(Process holder) throws IOException, InterruptedException {
        try (InputStream input = holder.getInputStream()) {
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(COMMAND_TIMEOUT_SECONDS);
            while (input.available() == 0 && holder.isAlive() && System.nanoTime() < deadline) {
                Thread.sleep(10);
            }
            if (input.available() == 0 || input.read() != LOCK_ACQUIRED) {
                throw new IOException("无法获取本机操作锁");
            }
            // 关闭调用方的写入端后，持锁进程收到 EOF 并退出。
            return holder.getOutputStream();
        } catch (IOException | InterruptedException | RuntimeException failure) {
            try {
                try {
                    holder.destroyForcibly();
                } finally {
                    holder.getOutputStream().close();
                }
            } catch (IOException | RuntimeException cleanupFailure) {
                failure.addSuppressed(cleanupFailure);
            }
            throw failure;
        }
    }

    private BusinessException failure(String reason, Path file, LaunchMode actual) {
        return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.LAUNCH_MODE_UPDATE_FAILED,
            "切换启动方式失败。", problem -> problem.setLaunchModeFailure(
                new LaunchModeFailure(Objects.requireNonNullElse(reason, "LAUNCHCTL_FAILED"), localPath(file),
                    actual)));
    }

    private Readback read() {
        String processKind = "UNKNOWN";
        LastExitVO lastExit = null;
        LaunchMode mode = LaunchMode.UNKNOWN;
        LaunchModeIssueVO issue = null;
        String failure = null;
        try {
            String domain = domain();
            Command job = printJob(domain + "/" + label);
            String loaded = job.code() == 0 ? field(job.text(), "path") : null;
            boolean ownedJob = ownsJob(loaded);
            processKind = processKind(job, ownedJob);
            if (MANAGED.equals(processKind)) {
                lastExit = lastExit(job.text());
            }
            Path selected = exists(automatic) ? automatic : manual;
            boolean login = selected.equals(automatic);
            boolean present = login || exists(selected);
            boolean inconsistentJob = job.code() == 0 && (!present || !ownedJob || !loadedModeMatches(job, loaded));
            if (present && !validConfig(selected, login)) {
                mode = LaunchMode.UNRECOGNIZED;
                issue = new LaunchModeIssueVO("UNPARSEABLE", localPath(selected));
            } else if (inconsistentJob) {
                mode = LaunchMode.UNRECOGNIZED;
                issue = new LaunchModeIssueVO("INCONSISTENT_WITH_LOADED", localPath(selected));
            } else if (login && disabled(domain)) {
                mode = LaunchMode.UNRECOGNIZED;
                issue = new LaunchModeIssueVO("INCONSISTENT_WITH_LOADED", localPath(selected));
            } else {
                mode = login ? LaunchMode.LOGIN : LaunchMode.MANUAL;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            failure = "TIMEOUT";
        } catch (IOException e) {
            failure = e instanceof AccessDeniedException ? "PERMISSION_DENIED" : "LAUNCHCTL_FAILED";
        } catch (TimeoutException e) {
            failure = "TIMEOUT";
        }
        String serviceUrl = "http://127.0.0.1:" + environment.port();
        return new Readback(new RuntimeStatusVO(processKind, pid, serviceUrl, startedAt, lastStop(), lastExit, mode,
            issue, Instant.now()), failure);
    }

    synchronized String restartTarget() throws IOException, InterruptedException, TimeoutException {
        String target = domain() + "/" + label;
        Command job = printJob(target);
        String kind = processKind(job, ownsJob(field(job.text(), "path")));
        return switch (kind) {
            case MANAGED -> target;
            case "UNMANAGED" -> null;
            default -> throw new IOException("无法确认当前进程是否由 Planloom LaunchAgent 管理");
        };
    }

    void kickstart(String target) throws IOException, InterruptedException, TimeoutException {
        Command result = command("/bin/launchctl", "kickstart", "-k", target);
        if (result.code() != 0) {
            throw new IOException("launchctl kickstart: " + result.text().strip());
        }
    }

    private static Command printJob(String target) throws IOException, InterruptedException, TimeoutException {
        Command job = command("/bin/launchctl", "print", target);
        if (job.code() != 0 && !job.text().contains(MISSING_JOB)) {
            throw new IOException("launchctl print");
        }
        return job;
    }

    private boolean ownsJob(String loaded) {
        return manual.toString().equals(loaded) || automatic.toString().equals(loaded);
    }

    private String processKind(Command job, boolean ownedJob) {
        if (job.code() == 0 && !ownedJob) {
            return "UNKNOWN";
        }
        return ownedJob && Long.toString(pid).equals(field(job.text(), "pid")) ? MANAGED : "UNMANAGED";
    }

    private void enableLogin() throws IOException, InterruptedException, TimeoutException {
        String domain = domain();
        if (!disabled(domain)) {
            return;
        }
        Command enabled = command("/bin/launchctl", "enable", domain + "/" + label);
        if (enabled.code() != 0) {
            throw failure("LAUNCHCTL_FAILED", automatic, read().status().launchMode());
        }
    }

    private void write(LaunchMode target) throws IOException {
        if (!Files.isRegularFile(jar)) {
            throw new IOException("找不到已安装的服务程序");
        }
        Files.createDirectories(environment.logDirectory());
        // 保留手动模板，便于取消自动启动及 CLI 下次启动。
        if (target == LaunchMode.MANUAL || !exists(manual)) {
            LocalEnvironment.writeAtomically(manual, plist(false));
        }
        if (target == LaunchMode.LOGIN) {
            Files.createDirectories(automatic.getParent());
            LocalEnvironment.writeAtomically(automatic, plist(true));
        } else {
            if (Files.isDirectory(automatic, LinkOption.NOFOLLOW_LINKS)) {
                throw new FileSystemException(automatic.toString(), null, "启动配置路径是目录");
            }
            Files.deleteIfExists(automatic);
        }
    }

    private boolean validConfig(Path file, boolean login)
        throws IOException, InterruptedException, TimeoutException {
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        // 先实际读取，区分无权限与结构损坏。
        try (InputStream input = Files.newInputStream(file)) {
            if (input.read() == -1) {
                return false;
            }
        }
        Command read = command("/usr/bin/plutil", "-convert", "json", "-o", "-", "--", file.toString());
        if (read.code() != 0) {
            return false;
        }
        try {
            JsonNode config = mapper.readTree(read.text());
            JsonNode args = config.path("ProgramArguments");
            return PLIST_KEYS.containsAll(config.propertyNames())
                && label.equals(config.path("Label").asString())
                && config.path("RunAtLoad").isBoolean() && config.path("RunAtLoad").asBoolean() == login
                && args.isArray() && args.size() >= 3 && args.path(0).asString().startsWith("/")
                && "-jar".equals(args.path(args.size() - 2).asString())
                && jar.toString().equals(args.path(args.size() - 1).asString());
        } catch (tools.jackson.core.JacksonException e) {
            return false;
        }
    }

    private boolean disabled(String domain)
        throws IOException, InterruptedException, TimeoutException {
        Command result = command("/bin/launchctl", "print-disabled", domain);
        if (result.code() != 0) {
            throw new IOException("launchctl print-disabled");
        }
        return result.text().lines().map(String::strip)
            .anyMatch(line -> line.equals("\"" + label + "\" => disabled") || line.equals("\"" + label + "\" => true"));
    }

    private boolean loadedModeMatches(Command job, String path) {
        // 已加载的是当前运行会话的配置，下次登录读取磁盘上的 LaunchAgent。
        String properties = Objects.requireNonNullElse(field(job.text(), "properties"), "");
        boolean runAtLoad = List.of(properties.split(" \\| ")).contains("runatload");
        boolean loadedArgumentsMatch = job.text().lines().anyMatch(line -> line.equals("\t\t" + jar));
        return loadedArgumentsMatch && runAtLoad == automatic.toString().equals(path);
    }

    private byte[] plist(boolean login) throws IOException {
        String java = ProcessHandle.current().info().command().orElseThrow(IOException::new);
        String isolated = environment.isolated()
            ? "<key>EnvironmentVariables</key><dict><key>PLANLOOM_HOME</key><string>"
                + xml(environment.home().toString()) + "</string></dict>"
            : "";
        return ("""
            <?xml version="1.0" encoding="UTF-8"?>
            <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
            <plist version="1.0"><dict>
              <key>Label</key><string>%s</string>
              <key>RunAtLoad</key><%s/>
              <key>ProgramArguments</key><array>
                <string>%s</string>
                <string>--enable-native-access=ALL-UNNAMED</string>
                <string>-Duser.home=%s</string>
                <string>-jar</string>
                <string>%s</string>
              </array>
              <key>WorkingDirectory</key><string>%s</string>
              <key>StandardOutPath</key><string>%s</string>
              <key>StandardErrorPath</key><string>%s</string>
              %s
            </dict></plist>
            """.formatted(label, login, xml(java), xml(userHome.toString()), xml(jar.toString()),
            xml(environment.home().toString()), xml(environment.logDirectory().resolve("stdout.log").toString()),
            xml(environment.logDirectory().resolve("stderr.log").toString()), isolated))
            .getBytes(StandardCharsets.UTF_8);
    }

    @EventListener(ApplicationReadyEvent.class)
    void recordReady() {
        started = true;
    }

    @PreDestroy
    void recordNormalStop() {
        if (!started) {
            return;
        }
        try {
            LocalEnvironment.writeAtomically(environment.home().resolve(STOP_FILE),
                Instant.now().toString().getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            log.warn("无法记录 Planloom 的正常停止时间", e);
        }
    }

    private Instant lastStop() {
        try {
            return Instant.parse(Files.readString(environment.home().resolve(STOP_FILE)).strip());
        } catch (IOException | DateTimeParseException e) {
            return null;
        }
    }

    private static LastExitVO lastExit(String text) {
        String code = field(text, "last exit code");
        String signal = field(text, "last terminating signal");
        Integer number = code != null && code.matches("-?\\d{1,9}") ? Integer.valueOf(code) : null;
        if (number == null && signal == null) {
            return null;
        }
        boolean normal = signal != null ? signal.matches("(?:Terminated|SIGTERM)(?:: 15)?")
            : number == 0 || number == 143;
        return new LastExitVO(normal ? "NORMAL" : "ABNORMAL", number, signal);
    }

    private LocalPath localPath(Path path) {
        return new LocalPath(path.startsWith(userHome) ? "~/" + userHome.relativize(path) : path.toString(),
            path.toString());
    }

    private static boolean exists(Path path) throws IOException {
        try {
            Files.readAttributes(path, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
            return true;
        } catch (NoSuchFileException e) {
            return false;
        }
    }

    private static String domain() throws IOException, InterruptedException, TimeoutException {
        Command id = command("/usr/bin/id", "-u");
        String domain = "gui/" + id.text().strip();
        if (id.code() != 0 || !UID.matcher(domain).matches()) {
            throw new IOException("id -u");
        }
        return domain;
    }

    private static String field(String output, String key) {
        String prefix = "\t" + key + " = ";
        return output.lines().filter(line -> line.startsWith(prefix)).findFirst()
            .map(line -> line.substring(prefix.length())).orElse(null);
    }

    private static Command command(String... arguments)
        throws IOException, InterruptedException, TimeoutException {
        Path output = Files.createTempFile("planloom-launchd-", ".txt");
        try {
            Process process =
                new ProcessBuilder(arguments).redirectErrorStream(true).redirectOutput(output.toFile()).start();
            try {
                awaitCommand(process, arguments[0], arguments[1]);
                return new Command(process.exitValue(), Files.readString(output));
            } finally {
                if (process.isAlive()) {
                    process.destroyForcibly();
                }
            }
        } finally {
            Files.deleteIfExists(output);
        }
    }

    static void awaitCommand(Process process, String executable, String action)
        throws InterruptedException, TimeoutException {
        if (!process.waitFor(COMMAND_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
            // 可执行文件和动作由调用点固定，后续参数可能含本机路径。
            log.warn("启动方式命令超时，命令={}，动作={}，限时={}秒",
                Path.of(executable).getFileName(), action, COMMAND_TIMEOUT_SECONDS);
            throw new TimeoutException(executable);
        }
    }

    private static String xml(String value) {
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static String digest(Path app) {
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(app.toRealPath().toString().getBytes(StandardCharsets.UTF_8)), 0, 8);
        } catch (IOException | java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException("无法确定隔离服务的 launchd Label", e);
        }
    }

    /** macOS 命令执行结果。 */
    private record Command(int code, String text) {
    }

    /** 可公开状态及用于写入错误的诊断分类。 */
    private record Readback(RuntimeStatusVO status, String failure) {
    }
}
