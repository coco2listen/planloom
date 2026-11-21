package com.planloom.setup.service.impl;

import com.planloom.common.exception.BusinessException;
import com.planloom.common.exception.FieldError;
import com.planloom.common.exception.ProblemCode;
import com.planloom.config.LocalEnvironment;
import com.planloom.config.RoutingDataSource;
import com.planloom.setup.model.dto.SchemaUpgradeConfirmationDTO;
import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.dto.UseExistingPlanningSpaceDTO;
import com.planloom.setup.model.enums.CloudSyncProvider;
import com.planloom.setup.model.enums.CloudSyncState;
import com.planloom.setup.model.enums.LocalPath;
import com.planloom.setup.model.enums.SchemaCompatibility;
import com.planloom.setup.model.enums.SetupDefaultBoundaryTime;
import com.planloom.setup.model.enums.SetupFailureCode;
import com.planloom.setup.model.enums.SetupKind;
import com.planloom.setup.model.enums.SetupLocationInaccessibleReason;
import com.planloom.setup.model.enums.SetupLocationStatus;
import com.planloom.setup.model.enums.SetupStatus;
import com.planloom.setup.model.enums.SetupStep;
import com.planloom.setup.model.enums.SetupStepState;
import com.planloom.setup.model.vo.CloudSyncVO;
import com.planloom.setup.model.vo.ExistingPlanningSpaceVO;
import com.planloom.setup.model.vo.InterruptedSetupVO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.model.vo.SetupDefaultsVO;
import com.planloom.setup.model.vo.SetupFailureVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.setup.model.vo.SetupStateVO;
import com.planloom.setup.model.vo.SetupStepVO;
import com.planloom.setup.service.SetupService;
import com.planloom.setup.service.impl.WorkspaceUpgrade.Upgrade;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.InputStream;
import java.io.Serial;
import java.nio.file.AccessDeniedException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.sql.SQLException;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * 持久化初始化参数、协调后台建库及恢复，并在数据库通过检查后启用规划空间。
 *
 * @author silas
 * @since 2026-11-20
 */
@Service
public class SetupServiceImpl implements SetupService {
    /** 创建规划空间时的固定步骤顺序。 */
    private static final List<SetupStep> CREATE_STEPS = List.of(SetupStep.CHECK_LOCATION,
        SetupStep.CREATE_SPACE, SetupStep.MIGRATE_SCHEMA, SetupStep.WRITE_INITIAL_CONFIG);
    /** 升级已有规划空间的固定步骤顺序。 */
    private static final List<SetupStep> UPGRADE_STEPS = List.of(SetupStep.CHECK_LOCATION, SetupStep.BACKUP_DATABASE,
        SetupStep.MIGRATE_SCHEMA, SetupStep.VERIFY_DATABASE, SetupStep.REMOVE_BACKUP);
    /** 保留近期位置检查，供接入请求复核其依据。 */
    private static final int MAX_LOCATION_CHECKS = 32;
    /** 规划空间内用于保存可接续初始化参数的文件名。 */
    private static final String ATTEMPT_FILE = "planloom-setup.json";
    /** 用于解释家目录简写并构造默认规划空间路径。 */
    private static final Path USER_HOME = userHome();

    /** 关闭初始化任务时等待当前工作完成的最长秒数。 */
    private static final int WORKER_SHUTDOWN_SECONDS = 5;
    /** macOS 的 iCloud Drive 本地目录。 */
    private static final Path ICLOUD_DRIVE = USER_HOME.resolve("Library/Mobile Documents");
    /** macOS 可配置为与 iCloud Drive 同步的桌面目录。 */
    private static final Path DESKTOP = USER_HOME.resolve("Desktop");
    /** macOS 可配置为与 iCloud Drive 同步的文稿目录。 */
    private static final Path DOCUMENTS = USER_HOME.resolve("Documents");

    private final LocalEnvironment environment;
    private final RoutingDataSource routing;
    private final WorkspaceDatabase database;
    private final WorkspaceUpgrade upgrades;
    private final JsonMapper json;
    private final Clock clock;
    private final ExecutorService worker = setupWorker();
    private final Map<String, CheckedUpgrade> locationChecks = new LinkedHashMap<>();
    private Attempt attempt;
    private Upgrade upgrade;
    private boolean startupReview;
    private SetupStatus status = SetupStatus.NOT_STARTED;
    private int stepIndex;
    private SetupFailureVO failure;
    private Path workspace;
    private String workspaceName;

    public SetupServiceImpl(LocalEnvironment environment, RoutingDataSource routing, WorkspaceDatabase database,
        WorkspaceUpgrade upgrades, JsonMapper json, Clock clock) {
        this.environment = environment;
        this.routing = routing;
        this.database = database;
        this.upgrades = upgrades;
        this.json = json;
        this.clock = clock;
    }

    private static ExecutorService setupWorker() {
        ThreadFactory factory = Executors.defaultThreadFactory();
        return new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(), work -> {
            Thread thread = factory.newThread(work);
            thread.setName("planloom-setup");
            return thread;
        });
    }

    @PostConstruct
    synchronized void recover() {
        LocalEnvironment.Settings settings = environment.settings();
        Path pointer = environment.home().resolve(ATTEMPT_FILE);
        if (settings.workspace() != null) {
            workspace = normalize(settings.workspace());
            workspaceName = settings.name();
        }
        try {
            if (Files.isRegularFile(pointer, LinkOption.NOFOLLOW_LINKS)) {
                Attempt last = readAttempt(pointer);
                if (workspace == null || last.location().equals(workspace.toString())) {
                    attempt = last;
                    workspace = Path.of(attempt.location());
                    workspaceName = attempt.name();
                }
            }
            if (workspace == null) {
                return;
            }
            Path file = workspace.resolve(WorkspaceDatabase.DATABASE_NAME);
            WorkspaceDatabase.Inspection found = safeInspect(file);
            upgrade = upgrades.read(workspace);
            if (upgrade != null) {
                if (upgrades.authorized(workspace, upgrade, found)) {
                    stepIndex = upgradeProgress(upgrade, found);
                    boolean recordedFailure = upgrade.failure() != null
                        && UPGRADE_STEPS.get(stepIndex) == upgrade.phase();
                    status = recordedFailure ? SetupStatus.FAILED : SetupStatus.INTERRUPTED;
                    if (recordedFailure) {
                        failure = upgradeFailure(upgrade, upgrade.failure(), UPGRADE_STEPS.get(stepIndex));
                    }
                } else {
                    status = SetupStatus.FAILED;
                    failure = upgradeFailure(upgrade, SetupFailureCode.LOCATION_CHANGED, SetupStep.CHECK_LOCATION);
                }
                return;
            }
            if (found != null && found.compatibility() != SchemaCompatibility.CURRENT) {
                attempt = null;
                startupReview = true;
                return;
            }
            if (attempt == null && Files.isRegularFile(workspace.resolve(ATTEMPT_FILE), LinkOption.NOFOLLOW_LINKS)) {
                attempt = readAttempt(workspace.resolve(ATTEMPT_FILE));
            }
            if (found != null && found.compatibility() == SchemaCompatibility.CURRENT) {
                database.activate(file);
                workspaceName = found.name();
                status = SetupStatus.COMPLETED;
                stepIndex = CREATE_STEPS.size();
            } else if (attempt != null && found == null && readableForCreation(file)) {
                status = SetupStatus.INTERRUPTED;
                stepIndex = progress(workspace);
            } else {
                status = SetupStatus.FAILED;
                stepIndex = 2;
                failure = new SetupFailureVO(SetupFailureCode.INTEGRITY_CHECK_FAILED,
                    "无法读取已有规划空间，请检查文件及权限。", null,
                    SetupStep.MIGRATE_SCHEMA);
            }
        } catch (IOException | SQLException | RuntimeException e) {
            status = SetupStatus.FAILED;
            stepIndex = 2;
            failure = new SetupFailureVO(SetupFailureCode.INTEGRITY_CHECK_FAILED, null, null, SetupStep.MIGRATE_SCHEMA);
        }
    }

    @PreDestroy
    void stop() {
        worker.shutdown();
        try {
            if (!worker.awaitTermination(WORKER_SHUTDOWN_SECONDS, TimeUnit.SECONDS)) {
                worker.shutdownNow();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            worker.shutdownNow();
        }
    }

    @Override
    public synchronized SetupStateVO state() {
        SetupDefaultsVO defaults = new SetupDefaultsVO(
            SetupDefaultBoundaryTime.DEFAULT,
            ZoneId.systemDefault().getId(),
            localPath(startupReview ? workspace : USER_HOME.resolve("Planloom")));
        if (upgrade != null) {
            return new SetupStateVO(defaults, failure, SetupKind.UPGRADE_EXISTING, utc(upgrade.lastAttemptAt()),
                localPath(workspace), upgrade.name(), utc(upgrade.startedAt()), status,
                steps(UPGRADE_STEPS, status, stepIndex));
        }
        if (startupReview) {
            return new SetupStateVO(defaults, null, null, null, null, null, null, status, List.of());
        }
        if (attempt != null) {
            return new SetupStateVO(defaults, failure, SetupKind.CREATE, utc(attempt.lastAttemptAt()),
                localPath(Path.of(attempt.location())), attempt.name(), utc(attempt.startedAt()),
                status, steps(CREATE_STEPS, status, stepIndex));
        }
        return new SetupStateVO(defaults, failure, null, null, workspace == null ? null : localPath(workspace),
            workspace == null ? null : workspaceName, null, status, List.of());
    }

    @Override
    public synchronized SetupLocationCheckVO check(String input) {
        ensureNotInitialized();
        Path path = normalize(input);
        String initialKey = databaseKey(path);
        SetupLocationCheckVO check = inspect(path);
        ExistingPlanningSpaceVO existing = check.existingSpace();
        boolean sameFile = initialKey != null && initialKey.equals(databaseKey(path));
        if (sameFile && existing != null && existing.schemaCompatibility() == SchemaCompatibility.UPGRADE_REQUIRED) {
            locationChecks.put(path.toString(),
                new CheckedUpgrade(initialKey, existing.schemaVersion(), existing.appSchemaVersion()));
            if (locationChecks.size() > MAX_LOCATION_CHECKS) {
                locationChecks.remove(locationChecks.keySet().iterator().next());
            }
        } else {
            locationChecks.remove(path.toString());
        }
        return check;
    }

    @Override
    public synchronized SetupStateVO start(StartSetupDTO request) {
        ensureNotInitialized();
        Path path = normalize(request.location());
        String name = request.name().strip();
        if (name.isEmpty()) {
            throw invalid("name", "规划空间名称不能为空");
        }
        ZoneId zone;
        try {
            zone = ZoneId.of(request.zoneId());
            if (!ZoneId.getAvailableZoneIds().contains(zone.getId())) {
                throw invalid("zoneId", "请选择有效的业务时区");
            }
        } catch (DateTimeException e) {
            throw invalid("zoneId", "请选择有效的业务时区");
        }
        if (status == SetupStatus.IN_PROGRESS) {
            if (attempt != null && attempt.sameParameters(path, name, zone.getId(), request.boundaryTime())) {
                return state();
            }
            throw conflict(ProblemCode.SETUP_IN_PROGRESS, "另一个初始化任务正在运行");
        }
        SetupLocationCheckVO check = inspect(path);
        if (check.status() != SetupLocationStatus.EMPTY) {
            throw locationError(ProblemCode.SETUP_LOCATION_CHANGED, "该位置已变化，请重新检查", check);
        }
        Instant now = clock.instant();
        return launch(
            path,
            new Attempt(path.toString(), name, zone.getId(), request.boundaryTime(), now, now),
            false);
    }

    @Override
    public synchronized SetupStateVO resume(String input) {
        ensureNotInitialized();
        Path path = normalize(input);
        if (status == SetupStatus.IN_PROGRESS) {
            if (path.equals(workspace)) {
                return state();
            }
            throw conflict(ProblemCode.SETUP_IN_PROGRESS, "另一个初始化任务正在运行");
        }
        SetupLocationCheckVO check = inspect(path);
        try {
            Upgrade recordedUpgrade = upgrades.read(path);
            if (recordedUpgrade != null) {
                WorkspaceDatabase.Inspection actual = safeInspect(path.resolve(WorkspaceDatabase.DATABASE_NAME));
                if (!upgrades.authorized(path, recordedUpgrade, actual)) {
                    throw locationError(ProblemCode.SETUP_LOCATION_CHANGED, "升级依据已变化，请重新检查", check);
                }
                return launchUpgrade(path, recordedUpgrade.retry(clock.instant()),
                    upgradeProgress(recordedUpgrade, actual));
            }
        } catch (IOException e) {
            throw conflict(ProblemCode.SETUP_NOT_RESUMABLE, "无法核实该位置的升级记录");
        }
        if (check.status() == SetupLocationStatus.EXISTING_SPACE) {
            return adopt(path, check);
        }
        Attempt recorded = check.status() == SetupLocationStatus.INTERRUPTED_SETUP ? tryReadAttempt(path) : null;
        if (recorded == null && attempt != null && path.toString().equals(attempt.location())
            && check.status() == SetupLocationStatus.EMPTY) {
            recorded = attempt;
        }
        if (recorded == null || !recorded.location().equals(path.toString())) {
            throw conflict(ProblemCode.SETUP_NOT_RESUMABLE, "该位置没有可接续的初始化任务");
        }
        return launch(
            path,
            new Attempt(recorded.location(), recorded.name(), recorded.zoneId(), recorded.boundaryTime(),
                recorded.startedAt(), clock.instant()),
            true);
    }

    @Override
    public synchronized SetupStateVO useExisting(UseExistingPlanningSpaceDTO request) {
        ensureNotInitialized();
        if (status == SetupStatus.IN_PROGRESS) {
            throw conflict(ProblemCode.SETUP_IN_PROGRESS, "另一个初始化任务正在运行");
        }
        Path path = normalize(request.location());
        SetupLocationCheckVO check = inspect(path);
        ExistingPlanningSpaceVO existing = check.existingSpace();
        SchemaUpgradeConfirmationDTO confirmation = request.confirmedUpgrade();
        CheckedUpgrade observed = confirmation == null ? null : locationChecks.remove(path.toString());
        if (existing == null) {
            boolean unreadable = hasDatabase(path) && check.status() == SetupLocationStatus.NOT_PLANNING_SPACE;
            ProblemCode code = observed == null && unreadable
                ? ProblemCode.PLANNING_SPACE_INCOMPATIBLE : ProblemCode.SETUP_LOCATION_CHANGED;
            throw locationError(code, "该位置无法接入，请重新检查", check);
        }
        boolean incompatible = existing.schemaCompatibility() == SchemaCompatibility.UNREADABLE
            || existing.schemaCompatibility() == SchemaCompatibility.NEWER_THAN_APP;
        boolean uncheckedIncompatible = observed == null && incompatible;
        if (confirmation == null || uncheckedIncompatible) {
            return adopt(path, check);
        }
        boolean sameDatabase = observed != null && observed.fileKey().equals(databaseKey(path));
        boolean sameVersion = sameDatabase && observed.matches(existing);
        if (!sameVersion || existing.schemaCompatibility() != SchemaCompatibility.UPGRADE_REQUIRED) {
            throw locationError(ProblemCode.SETUP_LOCATION_CHANGED, "升级依据已变化，请重新检查并确认", check);
        }
        if (!observed.matches(confirmation)) {
            throw locationError(ProblemCode.PLANNING_SPACE_INCOMPATIBLE, "请确认正确的源版本和目标版本", check);
        }
        try {
            Upgrade parameters = upgrades.prepare(path, existing.name(), observed.fileKey(), observed.from(),
                observed.to(), clock.instant());
            return launchUpgrade(path, parameters, 0);
        } catch (IOException e) {
            throw locationError(ProblemCode.SETUP_LOCATION_CHANGED, "无法记录升级，请检查位置及权限", inspect(path));
        }
    }

    private static boolean hasDatabase(Path path) {
        return Files.exists(path.resolve(WorkspaceDatabase.DATABASE_NAME), LinkOption.NOFOLLOW_LINKS);
    }

    private static String databaseKey(Path path) {
        try {
            return WorkspaceUpgrade.fileKey(path.resolve(WorkspaceDatabase.DATABASE_NAME));
        } catch (IOException e) {
            return null;
        }
    }

    private SetupStateVO adopt(Path path, SetupLocationCheckVO check) {
        ExistingPlanningSpaceVO existing = check.existingSpace();
        if (existing == null) {
            throw locationError(ProblemCode.SETUP_LOCATION_CHANGED, "该位置已变化，请重新检查", check);
        }
        if (existing.schemaCompatibility() != SchemaCompatibility.CURRENT) {
            throw locationError(ProblemCode.PLANNING_SPACE_INCOMPATIBLE, "规划空间结构与当前应用不兼容", check);
        }
        try {
            environment.remember(path, existing.name());
            database.activate(path.resolve(WorkspaceDatabase.DATABASE_NAME));
            workspace = path;
            workspaceName = existing.name();
            attempt = tryReadAttempt(path);
            upgrade = null;
            startupReview = false;
            status = SetupStatus.COMPLETED;
            stepIndex = CREATE_STEPS.size();
            failure = null;
            return state();
        } catch (IOException | SQLException e) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "无法接入规划空间");
        }
    }

    @Override
    public synchronized PlanningSpaceVO planningSpace() {
        String configuredWorkspace = environment.settings().workspace();
        if (!routing.isReady() || configuredWorkspace == null) {
            throw conflict(ProblemCode.NOT_INITIALIZED, "请先初始化规划空间");
        }
        Path location = normalize(configuredWorkspace);
        return new PlanningSpaceVO(
            localPath(environment.home()),
            cloud(location),
            localPath(location.resolve(WorkspaceDatabase.DATABASE_NAME)),
            localPath(location),
            localPath(environment.logDirectory()),
            workspaceName);
    }

    private SetupStateVO launch(Path path, Attempt parameters, boolean resume) {
        try {
            saveAttempt(environment.home().resolve(ATTEMPT_FILE), parameters);
            environment.remember(path, parameters.name());
        } catch (IOException e) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "无法保存本地初始化参数");
        }
        workspace = path;
        workspaceName = parameters.name();
        attempt = parameters;
        upgrade = null;
        startupReview = false;
        status = SetupStatus.IN_PROGRESS;
        failure = null;
        stepIndex = 0;
        SetupStateVO accepted = state();
        worker.execute(() -> run(path, parameters, resume));
        return accepted;
    }

    private SetupStateVO launchUpgrade(Path path, Upgrade parameters, int startStep) {
        try {
            upgrades.save(path, parameters);
            environment.remember(path, parameters.name());
        } catch (IOException e) {
            throw new BusinessException(HttpStatus.INTERNAL_SERVER_ERROR, ProblemCode.INTERNAL_ERROR, "无法保存本地升级参数");
        }
        workspace = path;
        workspaceName = parameters.name();
        attempt = null;
        upgrade = parameters;
        startupReview = false;
        status = SetupStatus.IN_PROGRESS;
        failure = null;
        stepIndex = startStep;
        SetupStateVO accepted = state();
        worker.execute(() -> runUpgrade(path, parameters));
        return accepted;
    }

    private void runUpgrade(Path path, Upgrade parameters) {
        Path file = path.resolve(WorkspaceDatabase.DATABASE_NAME);
        Upgrade current = parameters;
        boolean verifying = false;
        try {
            recheckUpgrade(path, current);
            if (current.phase() == SetupStep.CHECK_LOCATION || current.phase() == SetupStep.BACKUP_DATABASE) {
                step(1);
                current = nextUpgradePhase(path, current, SetupStep.BACKUP_DATABASE);
                current = upgrades.reserveBackup(path, current);
                upgrades.createBackup(file, current);
                recheckUpgrade(path, current);
                current = nextUpgradePhase(path, current, SetupStep.MIGRATE_SCHEMA);
            }
            if (current.phase() == SetupStep.MIGRATE_SCHEMA) {
                step(2);
                upgrades.verifyBackup(current);
                if (recheckUpgrade(path, current).compatibility() != SchemaCompatibility.CURRENT) {
                    database.upgrade(file);
                }
                current = nextUpgradePhase(path, current, SetupStep.VERIFY_DATABASE);
            }
            step(current.phase() == SetupStep.REMOVE_BACKUP ? 4 : 3);
            recheckUpgrade(path, current);
            verifying = true;
            database.verifyUpgrade(file);
            verifying = false;
            if (current.phase() != SetupStep.REMOVE_BACKUP) {
                current = nextUpgradePhase(path, current, SetupStep.REMOVE_BACKUP);
            }
            step(4);
            upgrades.removeBackup(current);
            upgrades.finish(path);
            database.activate(file);
            synchronized (this) {
                upgrade = current;
                status = SetupStatus.COMPLETED;
                stepIndex = UPGRADE_STEPS.size();
            }
        } catch (IOException | SQLException | RuntimeException e) {
            SetupStep failedStep = verifying ? SetupStep.VERIFY_DATABASE : UPGRADE_STEPS.get(stepIndex);
            SetupFailureCode code = e instanceof LocationChangedException ? SetupFailureCode.LOCATION_CHANGED
                : upgradeFailureCode(failedStep);
            Upgrade failed = current.failed(code);
            try {
                if (upgrades.hasDatabaseIdentity(path, failed)) {
                    upgrades.save(path, failed);
                }
            } catch (IOException ignored) {
                // 系统以此前已持久化的阶段和实际文件为准进行接续。
            }
            synchronized (this) {
                upgrade = failed;
                status = SetupStatus.FAILED;
                stepIndex = UPGRADE_STEPS.indexOf(failedStep);
                failure = upgradeFailure(failed, code, failedStep);
            }
        }
    }

    private WorkspaceDatabase.Inspection recheckUpgrade(Path path, Upgrade current) throws IOException {
        WorkspaceDatabase.Inspection found = safeInspect(path.resolve(WorkspaceDatabase.DATABASE_NAME));
        if (!upgrades.authorized(path, current, found)) {
            throw new LocationChangedException();
        }
        return found;
    }

    private Upgrade nextUpgradePhase(Path path, Upgrade current, SetupStep phase) throws IOException {
        Upgrade next = current.advance(phase, current.backupKey());
        upgrades.save(path, next);
        return next;
    }

    private static int upgradeProgress(Upgrade upgrade, WorkspaceDatabase.Inspection found) {
        if (upgrade.phase() == SetupStep.MIGRATE_SCHEMA && found.compatibility() == SchemaCompatibility.CURRENT) {
            return 3;
        }
        return UPGRADE_STEPS.indexOf(upgrade.phase());
    }

    private static SetupFailureCode upgradeFailureCode(SetupStep step) {
        return switch (step) {
            case BACKUP_DATABASE -> SetupFailureCode.BACKUP_FAILED;
            case MIGRATE_SCHEMA -> SetupFailureCode.MIGRATION_FAILED;
            case VERIFY_DATABASE -> SetupFailureCode.INTEGRITY_CHECK_FAILED;
            case REMOVE_BACKUP -> SetupFailureCode.BACKUP_REMOVAL_FAILED;
            default -> SetupFailureCode.IO_ERROR;
        };
    }

    private static SetupFailureVO upgradeFailure(Upgrade upgrade, SetupFailureCode code, SetupStep step) {
        String detail = switch (code) {
            case LOCATION_CHANGED -> "规划空间位置或升级版本已变化，请重新检查。";
            case BACKUP_FAILED -> "无法创建或验证数据库备份，请检查目录权限和剩余空间。";
            case BACKUP_REMOVAL_FAILED -> "无法移除临时备份，请检查其是否被占用以及目录权限。";
            case MIGRATION_FAILED -> "迁移未完成，请保留恢复文件。";
            case INTEGRITY_CHECK_FAILED -> "数据库校验未通过，请保留恢复文件。";
            default -> "无法继续升级，请检查规划空间是否可访问。";
        };
        LocalPath recovery = upgrade.backupKey() == null ? null : localPath(upgrade.backup());
        return new SetupFailureVO(code, detail, recovery, step);
    }

    /**
     * 后台任务根据目录标记与数据库实况恢复进度，确认已完成迁移时跳过该步骤。
     *
     * @param path 需要初始化的规划空间路径
     * @param parameters 已记录的初始化参数
     * @param resume 是否允许接续与原参数匹配的中断任务
     */
    private void run(Path path, Attempt parameters, boolean resume) {
        try {
            SetupLocationCheckVO location = inspect(path);
            Attempt recorded = tryReadAttempt(path);
            if (location.status() == SetupLocationStatus.EMPTY) {
                step(1);
                Files.createDirectories(path,
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
                if (inspect(path).status() != SetupLocationStatus.EMPTY) {
                    throw new LocationChangedException();
                }
                Files.write(path.resolve(ATTEMPT_FILE), json.writeValueAsBytes(parameters),
                    java.nio.file.StandardOpenOption.CREATE_NEW, java.nio.file.StandardOpenOption.WRITE,
                    java.nio.file.StandardOpenOption.SYNC);
            } else if (!resume || recorded == null || !recorded.sameParameters(
                path,
                parameters.name(),
                parameters.zoneId(),
                parameters.boundaryTime())
                || location.status() != SetupLocationStatus.INTERRUPTED_SETUP) {
                throw new LocationChangedException();
            } else {
                saveAttempt(path.resolve(ATTEMPT_FILE), parameters);
            }
            Path file = path.resolve(WorkspaceDatabase.DATABASE_NAME);
            if (Files.exists(file, LinkOption.NOFOLLOW_LINKS)
                && !Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
                throw new LocationChangedException();
            }
            step(2);
            if (!database.migrated(file)) {
                database.migrate(file);
            }
            step(3);
            database.initialize(
                file,
                parameters.name(),
                ZoneId.of(parameters.zoneId()),
                LocalTime.parse(parameters.boundaryTime()),
                clock.instant(),
                resume);
            database.activate(file);
            synchronized (this) {
                status = SetupStatus.COMPLETED;
                stepIndex = CREATE_STEPS.size();
            }
        } catch (IOException | SQLException | RuntimeException e) {
            synchronized (this) {
                status = SetupStatus.FAILED;
                SetupFailureCode code = failureCode(e);
                failure = new SetupFailureVO(code, null, null, CREATE_STEPS.get(stepIndex));
            }
        }
    }

    private SetupFailureCode failureCode(Exception failure) {
        if (failure instanceof LocationChangedException) {
            return SetupFailureCode.LOCATION_CHANGED;
        }
        if (failure instanceof AccessDeniedException) {
            return SetupFailureCode.PERMISSION_DENIED;
        }
        return stepIndex == 2 ? SetupFailureCode.MIGRATION_FAILED : SetupFailureCode.IO_ERROR;
    }

    private synchronized void step(int index) {
        stepIndex = index;
    }

    private SetupLocationCheckVO inspect(Path path) {
        LocalPath location = localPath(path);
        CloudSyncVO cloudSync = cloud(path);
        SetupLocationCheckVO empty = new SetupLocationCheckVO(
            cloudSync, null, null, null, location, SetupLocationStatus.EMPTY, null);
        if (Files.exists(path, LinkOption.NOFOLLOW_LINKS) && !Files.isDirectory(path)) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.NOT_A_DIRECTORY);
        }
        Path ancestor = path;
        while (ancestor != null && !Files.exists(ancestor, LinkOption.NOFOLLOW_LINKS)) {
            ancestor = ancestor.getParent();
        }
        if (ancestor == null || !Files.isDirectory(ancestor)) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.NOT_A_DIRECTORY);
        }
        if (!Files.isReadable(ancestor) || !Files.isWritable(ancestor) || !Files.isExecutable(ancestor)) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.PERMISSION_DENIED);
        }
        if (!path.equals(ancestor)) {
            return empty;
        }
        try (Stream<Path> entries = Files.list(path)) {
            if (entries.findAny().isEmpty()) {
                return empty;
            }
        } catch (AccessDeniedException e) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.PERMISSION_DENIED);
        } catch (IOException e) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.IO_ERROR);
        }
        Path file = path.resolve(WorkspaceDatabase.DATABASE_NAME);
        WorkspaceDatabase.Inspection found = safeInspect(file);
        try {
            Upgrade recorded = upgrades.read(path);
            if (recorded != null) {
                int progress = upgrades.authorized(path, recorded, found) ? upgradeProgress(recorded, found) : 0;
                InterruptedSetupVO interrupted = new InterruptedSetupVO(SetupKind.UPGRADE_EXISTING,
                    utc(recorded.lastAttemptAt()), recorded.name(),
                    steps(UPGRADE_STEPS, SetupStatus.INTERRUPTED, progress));
                return new SetupLocationCheckVO(cloudSync, null, null, interrupted, location,
                    SetupLocationStatus.INTERRUPTED_SETUP, null);
            }
        } catch (IOException | RuntimeException e) {
            return inaccessible(location, cloudSync, SetupLocationInaccessibleReason.IO_ERROR);
        }
        if (found != null) {
            ExistingPlanningSpaceVO existing = new ExistingPlanningSpaceVO(
                database.schemaVersion(),
                localPath(file),
                found.lastUsedAt() == null ? null : utc(Instant.ofEpochMilli(found.lastUsedAt())),
                found.name(),
                found.compatibility(),
                found.version(),
                utc(Instant.ofEpochMilli(found.completedAt())));
            return new SetupLocationCheckVO(
                cloudSync, existing, null, null, location, SetupLocationStatus.EXISTING_SPACE, null);
        }
        Attempt stored = tryReadAttempt(path);
        if (stored != null && stored.location().equals(path.toString()) && readableForCreation(file)) {
            InterruptedSetupVO interrupted = new InterruptedSetupVO(
                SetupKind.CREATE, utc(stored.lastAttemptAt()), stored.name(),
                steps(CREATE_STEPS, SetupStatus.INTERRUPTED, progress(path)));
            return new SetupLocationCheckVO(
                cloudSync, null, null, interrupted, location, SetupLocationStatus.INTERRUPTED_SETUP, null);
        }
        return new SetupLocationCheckVO(cloudSync, null, null, null, location, SetupLocationStatus.NOT_PLANNING_SPACE,
            localPath(path.resolve("Planloom")));
    }

    private WorkspaceDatabase.Inspection safeInspect(Path file) {
        try {
            return database.inspect(file);
        } catch (SQLException e) {
            return null;
        }
    }

    private boolean readableForCreation(Path file) {
        if (Files.notExists(file, LinkOption.NOFOLLOW_LINKS)) {
            return true;
        }
        try {
            database.verifyIntegrity(file);
            return true;
        } catch (SQLException e) {
            return false;
        }
    }

    private int progress(Path path) {
        if (!Files.isDirectory(path) || !Files.isRegularFile(path.resolve(ATTEMPT_FILE), LinkOption.NOFOLLOW_LINKS)) {
            return 1;
        }
        return database.migrated(path.resolve(WorkspaceDatabase.DATABASE_NAME)) ? 3 : 2;
    }

    private static List<SetupStepVO> steps(List<SetupStep> steps, SetupStatus status, int current) {
        return java.util.stream.IntStream.range(0, steps.size()).mapToObj(index -> {
            SetupStepState state =
                index < current ? SetupStepState.DONE : index > current ? SetupStepState.PENDING : switch (status) {
                    case FAILED -> SetupStepState.FAILED;
                    case INTERRUPTED -> SetupStepState.INTERRUPTED;
                    case IN_PROGRESS -> SetupStepState.RUNNING;
                    case COMPLETED -> SetupStepState.DONE;
                    case NOT_STARTED -> SetupStepState.PENDING;
                };
            return new SetupStepVO(state, steps.get(index));
        }).toList();
    }

    private Attempt readAttempt(Path marker) throws IOException {
        try (InputStream input = Files.newInputStream(marker, LinkOption.NOFOLLOW_LINKS)) {
            Attempt read = json.readValue(input, Attempt.class);
            if (read == null || read.name() == null || read.location() == null || read.startedAt() == null
                || read.lastAttemptAt() == null
                || read.zoneId() == null || !ZoneId.getAvailableZoneIds().contains(read.zoneId())
                || read.boundaryTime() == null || !read.boundaryTime().matches("([01][0-9]|2[0-3]):00")) {
                throw new IOException("Invalid setup marker");
            }
            return read;
        }
    }

    private Attempt tryReadAttempt(Path path) {
        try {
            return readAttempt(path.resolve(ATTEMPT_FILE));
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private void saveAttempt(Path marker, Attempt parameters) throws IOException {
        LocalEnvironment.writeAtomically(marker, json.writeValueAsBytes(parameters));
    }

    private void ensureNotInitialized() {
        if (routing.isReady()) {
            throw conflict(ProblemCode.ALREADY_INITIALIZED, "规划空间已初始化");
        }
    }

    private static Path userHome() {
        Path path = Path.of(System.getProperty("user.home")).toAbsolutePath().normalize();
        try {
            return path.toRealPath();
        } catch (IOException ignored) {
            return path;
        }
    }

    private static Path normalize(String input) {
        try {
            Path requested = "~".equals(input) ? USER_HOME
                : input.startsWith("~/") ? USER_HOME.resolve(input.substring(2)) : Path.of(input);
            if (!requested.isAbsolute()) {
                throw invalid("location", "请输入绝对路径或以 ~/ 开头的位置");
            }
            ArrayDeque<Path> missing = new ArrayDeque<>();
            Path existing = requested;
            while (existing != null && !Files.exists(existing, LinkOption.NOFOLLOW_LINKS)) {
                missing.push(existing.getFileName());
                existing = existing.getParent();
            }
            if (existing == null) {
                return requested.normalize();
            }
            Path resolved = existing.toRealPath();
            while (!missing.isEmpty()) {
                resolved = resolved.resolve(missing.pop());
            }
            return resolved.normalize();
        } catch (java.nio.file.InvalidPathException e) {
            throw invalid("location", "规划空间位置无效");
        } catch (IOException e) {
            return Path.of(input.startsWith("~/") ? USER_HOME.resolve(input.substring(2)).toString() : input)
                .normalize();
        }
    }

    private static LocalPath localPath(Path path) {
        String display = path.startsWith(USER_HOME)
            ? "~" + (USER_HOME.equals(path) ? "" : "/" + USER_HOME.relativize(path)) : path.toString();
        return new LocalPath(display, path.toString());
    }

    private static CloudSyncVO cloud(Path path) {
        if (path.startsWith(ICLOUD_DRIVE)) {
            return new CloudSyncVO(CloudSyncProvider.ICLOUD_DRIVE, CloudSyncState.SYNCED);
        }
        Path storage = USER_HOME.resolve("Library/CloudStorage");
        if (path.startsWith(storage) && !path.equals(storage)) {
            String name = storage.relativize(path).getName(0).toString().toLowerCase(Locale.ROOT);
            CloudSyncProvider provider = switch (name.split("-")[0]) {
                case "dropbox" -> CloudSyncProvider.DROPBOX;
                case "onedrive" -> CloudSyncProvider.ONEDRIVE;
                case "googledrive" -> CloudSyncProvider.GOOGLE_DRIVE;
                case "box" -> CloudSyncProvider.BOX;
                default -> CloudSyncProvider.OTHER;
            };
            return new CloudSyncVO(provider, CloudSyncState.SYNCED);
        }
        if (path.startsWith(DESKTOP) || path.startsWith(DOCUMENTS)) {
            return new CloudSyncVO(CloudSyncProvider.ICLOUD_DRIVE, CloudSyncState.POSSIBLY_SYNCED);
        }
        return new CloudSyncVO(null, CloudSyncState.NONE);
    }

    private static SetupLocationCheckVO inaccessible(
        LocalPath location, CloudSyncVO cloudSync, SetupLocationInaccessibleReason reason) {
        return new SetupLocationCheckVO(cloudSync, null, reason, null, location, SetupLocationStatus.INACCESSIBLE,
            null);
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }

    private static BusinessException invalid(String field, String message) {
        return new BusinessException(HttpStatus.BAD_REQUEST, ProblemCode.VALIDATION_FAILED,
            message, problem -> problem.setFieldErrors(List.of(new FieldError(field, message))));
    }

    private static BusinessException conflict(ProblemCode code, String message) {
        return new BusinessException(HttpStatus.CONFLICT, code, message);
    }

    private static BusinessException locationError(ProblemCode code, String message, SetupLocationCheckVO check) {
        return new BusinessException(HttpStatus.CONFLICT, code, message, problem -> problem.setLocationCheck(check));
    }

    /**
     * 记录用户看到的版本及数据库文件身份，供确认时重新检查。
     *
     * @author silas
     * @since 2026-11-21
     */
    private record CheckedUpgrade(String fileKey, String from, String to) {
        boolean matches(SchemaUpgradeConfirmationDTO confirmation) {
            return from.equals(confirmation.fromSchemaVersion()) && to.equals(confirmation.toSchemaVersion());
        }

        boolean matches(ExistingPlanningSpaceVO actual) {
            return from.equals(actual.schemaVersion()) && to.equals(actual.appSchemaVersion());
        }
    }

    /**
     * 持久化初始化参数和尝试时刻，供请求重试或进程重启后接续。
     *
     * @author silas
     * @since 2026-11-20
     */
    private record Attempt(String location, String name, String zoneId, String boundaryTime, Instant startedAt,
        Instant lastAttemptAt) {
        boolean sameParameters(Path path, String requestedName, String zone, String boundary) {
            return location.equals(path.toString()) && name.equals(requestedName) && zoneId.equals(zone)
                && boundaryTime.equals(boundary);
        }
    }

    /**
     * 后台复核发现初始化位置发生变化时，用于标记对应的失败原因。
     *
     * @author silas
     * @since 2026-11-20
     */
    private static class LocationChangedException extends RuntimeException {
        /** 异常类型的 Java 序列化版本。 */
        @Serial
        private static final long serialVersionUID = 1L;
    }
}
