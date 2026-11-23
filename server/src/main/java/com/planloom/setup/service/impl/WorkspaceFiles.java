package com.planloom.setup.service.impl;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Objects;
import java.util.stream.Stream;

/**
 * 规划空间启动时使用的目录和文件操作。
 *
 * @author silas
 * @since 2026-11-21
 */
final class WorkspaceFiles {
    private WorkspaceFiles() {}

    static Path physicalPath(Path path) throws IOException {
        ArrayDeque<Path> missing = new ArrayDeque<>();
        Path ancestor = path;
        while (Files.notExists(ancestor, LinkOption.NOFOLLOW_LINKS)) {
            missing.push(ancestor.getFileName());
            ancestor = ancestor.getParent();
        }
        Path resolved = ancestor.toRealPath();
        while (!missing.isEmpty()) {
            resolved = resolved.resolve(missing.pop());
        }
        return resolved;
    }

    static void createDirectories(Path directory) throws IOException {
        Files.createDirectories(directory,
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
    }

    static void createPrivateDirectory(Path directory) throws IOException {
        Files.createDirectory(directory,
            PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
    }

    static boolean empty(Path location) throws IOException {
        if (Files.notExists(location, LinkOption.NOFOLLOW_LINKS)) {
            return true;
        }
        if (!Files.isDirectory(location, LinkOption.NOFOLLOW_LINKS)) {
            return false;
        }
        try (Stream<Path> entries = Files.list(location)) {
            return entries.findAny().isEmpty();
        }
    }

    static String identity(Path location) throws IOException {
        BasicFileAttributes attributes = Files.readAttributes(location, BasicFileAttributes.class,
            LinkOption.NOFOLLOW_LINKS);
        if (!attributes.isDirectory() || attributes.fileKey() == null) {
            throw new IOException("规划空间的目录身份不可验证");
        }
        return attributes.fileKey().toString();
    }

    static String databaseIdentity(Path file) throws IOException {
        return databaseAttributes(file).fileKey().toString();
    }

    static String databaseVersion(Path file) throws IOException {
        Path wal = file.resolveSibling(file.getFileName() + "-wal");
        String walVersion = Files.notExists(wal, LinkOption.NOFOLLOW_LINKS) ? "" : fileVersion(wal);
        return fileVersion(file) + "\n" + walVersion;
    }

    private static String fileVersion(Path file) throws IOException {
        BasicFileAttributes attributes = databaseAttributes(file);
        return attributes.fileKey() + "|" + attributes.creationTime() + "|" + attributes.lastModifiedTime()
            + "|" + attributes.size();
    }

    private static BasicFileAttributes databaseAttributes(Path file) throws IOException {
        BasicFileAttributes attributes = Files.readAttributes(file, BasicFileAttributes.class,
            LinkOption.NOFOLLOW_LINKS);
        if (!attributes.isRegularFile() || attributes.fileKey() == null) {
            throw new IOException("规划空间数据库的文件身份不可验证");
        }
        return attributes;
    }

    static boolean overlaps(Path left, Path right) {
        return left.startsWith(right) || right.startsWith(left);
    }

    static void copySnapshots(Path source, Path destination) throws IOException {
        if (Files.notExists(source, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try (Stream<Path> files = Files.walk(source)) {
            for (Path file : files.toList()) {
                Path target = destination.resolve(source.relativize(file));
                if (Files.isDirectory(file, LinkOption.NOFOLLOW_LINKS)) {
                    createDirectories(target);
                } else if (Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
                    Files.copy(file, target, LinkOption.NOFOLLOW_LINKS);
                } else {
                    throw new IOException("快照目录含无法安全复制的文件");
                }
            }
        }
    }

    static void deleteTree(Path directory) throws IOException {
        if (Files.notExists(directory, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        try (Stream<Path> entries = Files.walk(directory)) {
            for (Path file : entries.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(file);
            }
        } catch (UncheckedIOException failure) {
            throw failure.getCause();
        }
    }

    static void deleteOwnedTree(Path directory, String key) throws IOException {
        if (Files.notExists(directory, LinkOption.NOFOLLOW_LINKS)) {
            return;
        }
        if (!Objects.equals(identity(directory), key)) {
            throw new IOException("目录已更换，未删除");
        }
        deleteTree(directory);
    }
}
