package com.planloom.config;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import com.planloom.setup.model.enums.RelocationMode;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.UUID;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.servlet.ConfigurableServletWebServerFactory;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * 加载本地配置及应用目录，限定服务监听地址，并原子更新规划空间配置。
 *
 * @author silas
 * @since 2026-11-20
 */
@Component
public class LocalEnvironment implements WebServerFactoryCustomizer<ConfigurableServletWebServerFactory> {
    /** TCP 端口的最大有效值。 */
    private static final int MAX_PORT = 65535;

    private final Path home;
    private final boolean isolated;
    private final JsonMapper mapper;
    private volatile Settings settings;

    public LocalEnvironment(Environment environment, JsonMapper mapper) throws IOException {
        this.mapper = mapper;
        String override = environment.getProperty("PLANLOOM_HOME");
        isolated = override != null;
        Path userHome = Path.of(System.getProperty("user.home"));
        if (override != null) {
            Path configuredHome = override.isBlank() ? null : Path.of(override);
            if (configuredHome == null || !configuredHome.isAbsolute() || !accessibleDirectory(configuredHome)) {
                throw new IllegalStateException("PLANLOOM_HOME 必须为可访问且已存在的绝对目录");
            }
            home = configuredHome.toRealPath();
        } else {
            home = Files.createDirectories(userHome.resolve("Library/Application Support/Planloom"),
                PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
        }
        Path config = home.resolve("config.json");
        if (isolated || Files.exists(config)) {
            try (InputStream input = Files.newInputStream(config)) {
                settings = mapper.readValue(input, Settings.class);
            }
        } else {
            settings = new Settings(18080, null, null, null, null, null, null);
        }
        if (!valid(settings)) {
            throw new IllegalStateException("Planloom 本地配置无效");
        }
    }

    private static boolean accessibleDirectory(Path path) {
        return Files.isDirectory(path) && Files.isReadable(path) && Files.isWritable(path);
    }

    private static boolean valid(Settings settings) {
        if (settings == null || settings.port() < 1 || settings.port() > MAX_PORT) {
            return false;
        }
        return settings.workspace() == null || Path.of(settings.workspace()).isAbsolute();
    }

    @Override
    public void customize(ConfigurableServletWebServerFactory factory) {
        factory.setPort(port());
        factory.setAddress(ipv4Loopback());
    }

    private static java.net.InetAddress ipv4Loopback() {
        try {
            return java.net.InetAddress.getByAddress(new byte[] {127, 0, 0, 1});
        } catch (java.net.UnknownHostException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    public Path home() {
        return home;
    }

    public Path logDirectory() {
        return isolated ? home.resolve("logs") : Path.of(System.getProperty("user.home"), "Library/Logs/Planloom");
    }

    public boolean isolated() {
        return isolated;
    }

    public int port() {
        return settings.port();
    }

    public Settings settings() {
        return settings;
    }

    public synchronized void save(Settings next) throws IOException {
        writeAtomically(home.resolve("config.json"), mapper.writeValueAsBytes(next));
        settings = next;
    }

    public static void writeAtomically(Path destination, byte[] data) throws IOException {
        Path temporary = Files.createTempFile(destination.getParent(), ".planloom-", ".tmp",
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        try {
            try (FileChannel channel =
                java.nio.channels.FileChannel.open(temporary, java.nio.file.StandardOpenOption.WRITE)) {
                ByteBuffer buffer = java.nio.ByteBuffer.wrap(data);
                while (buffer.hasRemaining()) {
                    channel.write(buffer);
                }
                channel.force(true);
            }
            Files.move(temporary, destination, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    /**
     * 本地配置文件中的监听端口、规划空间及重启操作。
     *
     * @author silas
     * @since 2026-11-20
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonIgnoreProperties("name")
    public record Settings(int port, @JsonSetter(nulls = Nulls.SET) String workspace,
        @JsonSetter(nulls = Nulls.SET) Relocation pendingRelocation,
        @JsonSetter(nulls = Nulls.SET) Cleanup cleanup,
        @JsonSetter(nulls = Nulls.SET) String relocationFailure,
        @JsonSetter(nulls = Nulls.SET) String relocationFailureTargetPath,
        @JsonSetter(nulls = Nulls.SET) String residualPath) {
    }

    /**
     * 由应用保存的搬迁请求与用于恢复的目录身份。
     *
     * @author silas
     * @since 2026-11-21
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Relocation(UUID id, RelocationMode mode, String directory, boolean deleteOldDirectory,
        @JsonSetter(nulls = Nulls.SET) String sourceKey,
        @JsonSetter(nulls = Nulls.SET) String sourceDatabaseKey,
        @JsonSetter(nulls = Nulls.SET) String sourceDatabaseVersion) {
    }

    /**
     * 已切换配置后尚待清理的旧目录。
     *
     * @author silas
     * @since 2026-11-21
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Cleanup(UUID id, String directory, @JsonSetter(nulls = Nulls.SET) String key,
        boolean deleteOldDirectory, String targetKey, String targetDatabaseKey,
        @JsonSetter(nulls = Nulls.SET) RelocationMode mode,
        @JsonSetter(nulls = Nulls.SET) String sourceDatabaseVersion) {
    }
}
