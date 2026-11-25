package com.planloom.integration.service.impl;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.integration.model.dto.InstallIntegrationsDTO;
import com.planloom.integration.model.dto.IntegrationItemDTO;
import com.planloom.integration.model.enums.IntegrationCheckFailureReason;
import com.planloom.integration.model.enums.IntegrationClient;
import com.planloom.integration.model.enums.IntegrationCompatibility;
import com.planloom.integration.model.enums.IntegrationState;
import com.planloom.integration.model.enums.ProgramState;
import com.planloom.integration.model.vo.IntegrationClientStatusVO;
import com.planloom.integration.model.vo.IntegrationInstallItemVO;
import com.planloom.integration.model.vo.IntegrationInstallResultVO;
import com.planloom.integration.model.vo.IntegrationStatusVO;
import com.planloom.integration.model.vo.McpIntegrationStatusVO;
import com.planloom.integration.model.vo.SkillIntegrationStatusVO;
import com.planloom.integration.service.IntegrationService;
import jakarta.validation.Validator;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.jar.Attributes;
import java.util.jar.JarFile;
import java.util.jar.Manifest;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 通过受控子进程调用安装器，并以数据库事务之外的真实配置检查报告状态。
 *
 * @author silas
 * @since 2026-11-21
 */
@Service
@RequiredArgsConstructor
public class IntegrationServiceImpl implements IntegrationService {
    /** 状态期限容纳客户端 CLI 检查。 */
    private static final int STATUS_SECONDS = 12;
    /** 安装期限覆盖两个 MCP 写入及其前后读回。 */
    private static final int INSTALL_SECONDS = 50;
    /** 固定的系统 PATH 条目。 */
    private static final List<String> SYSTEM_PATH = List.of("/usr/bin", "/bin", "/usr/sbin", "/sbin");
    /** 项目目录参数的最大长度。 */
    private static final int MAX_DIRECTORY_LENGTH = 4_096;
    /** 路径参数不允许包含的 ASCII 控制字符。 */
    private static final Pattern DIRECTORY_CONTROL_CHARACTER = Pattern.compile("[\\x00-\\x1f\\x7f]");
    /** 共用安装器错误输出的字段。 */
    private static final String ERROR_FIELD = "error";
    /** 安装器因串行锁返回的错误码。 */
    private static final String INSTALLER_BUSY = "INSTALLER_BUSY";
    /** 四项结果与两个客户端状态的输出上限。 */
    private static final int MAX_OUTPUT_BYTES = 65_536;
    /** 无法启动安装器时仍可显示的两个主 Skill 的数量。 */
    private static final int EXPECTED_SKILLS = 2;

    /** 发行构建允许的版本格式。 */
    private static final Pattern RELEASE_VERSION = Pattern.compile("[0-9]+\\.[0-9]+\\.[0-9]+([.-][a-zA-Z0-9.-]+)?");

    private final Clock clock;
    private final LocalEnvironment environment;
    private final JsonMapper mapper;
    private final Validator validator;
    private final AtomicBoolean installing = new AtomicBoolean();

    @Override
    public IntegrationStatusVO status(String directory) {
        if (directory != null) {
            validateDirectoryArgument(directory);
        }
        Instant checkedAt = clock.instant();
        List<String> arguments = directory == null ? List.of("status") : List.of("status", directory);
        InstallerOutput<IntegrationStatusVO> read = invoke(arguments, STATUS_SECONDS, IntegrationStatusVO.class);
        String releaseVersion = releaseVersion();
        return read.reason() == null ? checkedStatus(read.data(), checkedAt, releaseVersion)
            : unknownStatus(checkedAt, read.reason(), releaseVersion);
    }

    @Override
    public IntegrationInstallResultVO install(InstallIntegrationsDTO body) {
        validateDirectoryArgument(body.directory());
        Set<IntegrationItemDTO> requested = new LinkedHashSet<>(body.items());
        if (requested.size() != body.items().size()) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED, "安装项不能重复");
        }
        if (!installing.compareAndSet(false, true)) {
            throw inProgress();
        }
        try {
            Instant checkedAt = clock.instant();
            List<String> arguments = new ArrayList<>();
            arguments.add("install");
            arguments.add(body.directory());
            for (IntegrationItemDTO item : requested) {
                arguments.add(item.client().name());
                arguments.add(item.kind().name());
            }
            InstallerOutput<IntegrationInstallResultVO> install =
                invoke(arguments, INSTALL_SECONDS, IntegrationInstallResultVO.class);
            if (install.reason() != null || install.data().items() == null) {
                throw unavailable();
            }
            LinkedHashMap<IntegrationItemDTO, IntegrationInstallItemVO> results = new LinkedHashMap<>();
            for (IntegrationInstallItemVO item : install.data().items()) {
                if (item == null || !validator.validate(item).isEmpty() || !consistentOutcome(item)) {
                    continue;
                }
                IntegrationItemDTO selection = new IntegrationItemDTO(item.client(), item.kind());
                if (requested.contains(selection)) {
                    results.putIfAbsent(selection, item);
                }
            }
            if (results.isEmpty()) {
                throw unavailable();
            }
            return new IntegrationInstallResultVO(List.copyOf(results.values()),
                checkedStatus(install.data().status(), checkedAt, releaseVersion()));
        } finally {
            installing.set(false);
        }
    }

    private boolean consistentOutcome(IntegrationInstallItemVO item) {
        return switch (item.outcome()) {
            case FAILED -> item.failure() != null && validator.validate(item.failure()).isEmpty()
                && item.conflict() == null;
            case CONFLICT -> item.conflict() != null && validator.validate(item.conflict()).isEmpty()
                && item.failure() == null;
            default -> item.conflict() == null && item.failure() == null;
        };
    }

    private BusinessException inProgress() {
        return new BusinessException(HttpStatus.CONFLICT, ProblemCode.INTEGRATION_INSTALL_IN_PROGRESS,
            "已有安装正在执行");
    }

    private BusinessException unavailable() {
        return new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTEGRATION_INSTALLER_UNAVAILABLE,
            "无法获得安装结果。请运行安装包内的「安装 AI 集成.command」。");
    }

    private String releaseVersion() {
        // 正式安装通过 current 同时切换 JAR、共用安装器和 Skill 目录。
        try (JarFile jar = new JarFile(environment.home().resolve("server.jar").toFile(), false)) {
            Manifest manifest = jar.getManifest();
            String version = manifest == null ? null : manifest.getMainAttributes()
                .getValue(Attributes.Name.IMPLEMENTATION_VERSION);
            return version != null && RELEASE_VERSION.matcher(version).matches() ? version : null;
        } catch (IOException unavailable) {
            return null;
        }
    }

    private IntegrationStatusVO checkedStatus(IntegrationStatusVO status, Instant checkedAt, String releaseVersion) {
        if (status == null || !validator.validate(status).isEmpty()) {
            return unknownStatus(checkedAt, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT, releaseVersion);
        }
        Set<IntegrationClient> clients = EnumSet.noneOf(IntegrationClient.class);
        for (IntegrationClientStatusVO client : status.clients()) {
            clients.add(client.client());
            if (client.client() == IntegrationClient.CLAUDE_CODE
                && client.compatibility() != IntegrationCompatibility.UNVERIFIED) {
                return unknownStatus(checkedAt, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT, releaseVersion);
            }
        }
        return clients.size() == IntegrationClient.values().length
            ? new IntegrationStatusVO(status.clients(), checkedAt, status.directory(), status.recordedDirectory(),
                releaseVersion)
            : unknownStatus(checkedAt, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT, releaseVersion);
    }

    private IntegrationStatusVO unknownStatus(Instant checkedAt, IntegrationCheckFailureReason reason,
        String releaseVersion) {
        return new IntegrationStatusVO(List.of(
            unknownClient(IntegrationClient.CODEX, IntegrationCompatibility.VERIFIED, reason),
            unknownClient(IntegrationClient.CLAUDE_CODE, IntegrationCompatibility.UNVERIFIED, reason)),
            checkedAt, null, null, releaseVersion);
    }

    private IntegrationClientStatusVO unknownClient(IntegrationClient client, IntegrationCompatibility compatibility,
        IntegrationCheckFailureReason reason) {
        return new IntegrationClientStatusVO(client, ProgramState.UNKNOWN, null, compatibility,
            new McpIntegrationStatusVO(IntegrationState.UNKNOWN, null, reason),
            new SkillIntegrationStatusVO(
                IntegrationState.UNKNOWN, null, EXPECTED_SKILLS, null, List.of(), reason));
    }

    private <T> InstallerOutput<T> invoke(List<String> arguments, int seconds, Class<T> type) {
        Process process;
        try {
            process = start(arguments);
        } catch (IOException | InvalidPathException | JacksonException unavailable) {
            return new InstallerOutput<>(null, IntegrationCheckFailureReason.INSTALLER_UNAVAILABLE);
        }
        FutureTask<byte[]> stdout = new FutureTask<>(() -> {
            try (InputStream input = process.getInputStream()) {
                return input.readNBytes(MAX_OUTPUT_BYTES + 1);
            }
        });
        Thread reader = Thread.ofVirtual().start(stdout);
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds);
        try {
            if (!process.waitFor(seconds, TimeUnit.SECONDS)) {
                return new InstallerOutput<>(null, IntegrationCheckFailureReason.TIMEOUT);
            }
            byte[] output = stdout.get(Math.max(0L, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
            if (output.length == 0 && process.exitValue() != 0) {
                return new InstallerOutput<>(null, IntegrationCheckFailureReason.EXECUTION_FAILED);
            }
            if (output.length > MAX_OUTPUT_BYTES) {
                return new InstallerOutput<>(null, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT);
            }
            JsonNode payload = mapper.readTree(output);
            if (payload == null || !payload.isObject()) {
                return new InstallerOutput<>(null, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT);
            }
            if (payload.hasNonNull(ERROR_FIELD)) {
                String error = payload.path(ERROR_FIELD).asString("");
                if (type == IntegrationInstallResultVO.class && INSTALLER_BUSY.equals(error)) {
                    throw inProgress();
                }
                rejectDirectory(error);
                return new InstallerOutput<>(null, IntegrationCheckFailureReason.EXECUTION_FAILED);
            }
            T data = mapper.treeToValue(payload, type);
            return data == null ? new InstallerOutput<>(null, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT)
                : new InstallerOutput<>(data, null);
        } catch (TimeoutException timeout) {
            return new InstallerOutput<>(null, IntegrationCheckFailureReason.TIMEOUT);
        } catch (JacksonException malformed) {
            return new InstallerOutput<>(null, IntegrationCheckFailureReason.UNPARSEABLE_OUTPUT);
        } catch (ExecutionException failed) {
            return new InstallerOutput<>(null, IntegrationCheckFailureReason.EXECUTION_FAILED);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return new InstallerOutput<>(null, IntegrationCheckFailureReason.EXECUTION_FAILED);
        } finally {
            process.descendants().toList().reversed().forEach(ProcessHandle::destroyForcibly);
            process.destroyForcibly();
            reader.interrupt();
        }
    }

    private void validateDirectoryArgument(String directory) {
        boolean invalidLength = directory.isEmpty() || directory.length() > MAX_DIRECTORY_LENGTH;
        if (invalidLength || DIRECTORY_CONTROL_CHARACTER.matcher(directory).find()) {
            rejectDirectory(ProblemCode.INTEGRATION_DIRECTORY_INVALID.name());
        }
    }

    private void rejectDirectory(String error) {
        String detail = switch (error) {
            case "INTEGRATION_DIRECTORY_INVALID" -> "请输入有效的目录绝对路径。";
            case "INTEGRATION_DIRECTORY_NOT_FOUND" -> "指定位置不是已存在的目录。";
            case "INTEGRATION_DIRECTORY_NOT_WRITABLE" -> "指定目录或项目配置目录不可写。";
            case "INTEGRATION_DIRECTORY_FORBIDDEN" -> "该目录或项目配置位置受保护。请选择其他目录或检查项目内的符号链接。";
            default -> null;
        };
        if (detail != null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.valueOf(error), detail);
        }
    }

    private Process start(List<String> arguments) throws IOException {
        Path app = environment.home();
        Path script = app.resolve("local/dist/planloom-integrations.js");
        Programs programs;
        try (InputStream input = Files.newInputStream(app.resolve("integration-programs.json"))) {
            programs = mapper.readValue(input, Programs.class);
        }
        Path node = programs == null ? null : absolute(programs.node());
        if (node == null || !Files.isRegularFile(node) || !Files.isExecutable(node) || !Files.isRegularFile(script)) {
            throw new IOException("缺少可执行的本地安装器");
        }
        List<String> command = new ArrayList<>(List.of(node.toString(), script.toString()));
        command.addAll(arguments);
        ProcessBuilder builder = new ProcessBuilder(command).directory(app.toFile())
            .redirectError(ProcessBuilder.Redirect.DISCARD);
        LinkedHashSet<String> search = new LinkedHashSet<>();
        addDirectory(search, node);
        addDirectory(search, absolute(programs.codex()));
        addDirectory(search, absolute(programs.claude()));
        search.addAll(SYSTEM_PATH);
        builder.environment().put("PATH", String.join(File.pathSeparator, search));
        Process process = builder.start();
        process.getOutputStream().close();
        return process;
    }

    private void addDirectory(Set<String> search, Path executable) {
        if (executable != null && executable.getParent() != null) {
            String directory = executable.getParent().toString();
            if (directory.indexOf(File.pathSeparatorChar) < 0) {
                search.add(directory);
            }
        }
    }

    private Path absolute(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        Path path = Path.of(value);
        return path.isAbsolute() ? path : null;
    }

    /**
     * 共用安装器记录的稳定程序入口。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record Programs(String node, @JsonSetter(nulls = Nulls.SET) String codex,
        @JsonSetter(nulls = Nulls.SET) String claude) {
    }

    /**
     * 安装器 stdout 的类型化数据或失败原因。
     *
     * @param <T> 对应命令的结构化结果
     * @author silas
     * @since 2026-11-21
     */
    private record InstallerOutput<T>(T data, IntegrationCheckFailureReason reason) {
    }
}
