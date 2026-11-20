package com.planloom.setup.controller;

import com.planloom.common.result.Result;
import com.planloom.setup.model.dto.SetupLocationDTO;
import com.planloom.setup.model.dto.StartSetupDTO;
import com.planloom.setup.model.dto.UseExistingPlanningSpaceDTO;
import com.planloom.setup.model.vo.PlanningSpaceVO;
import com.planloom.setup.model.vo.SetupLocationCheckVO;
import com.planloom.setup.model.vo.SetupStateVO;
import com.planloom.setup.service.SetupService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 提供规划空间位置检查、创建、接续、接入和状态查询的 Web 接口。
 *
 * @author silas
 * @since 2026-11-20
 */
@Validated
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SetupController {
    private final SetupService setup;

    /**
     * 从 Web 读取规划空间的当前初始化状态。
     *
     * @return 初始化进度、失败详情与表单默认值
     */
    @Operation(
        summary = "读取初始化状态",
        description = "Web only. Initialization state for /setup, polled while IN_PROGRESS. Re-derived from the"
            + " application configuration, planloom-setup.json in the planning space, the database, the"
            + " Flyway history and planning_space.setup_completed_at, not only from progress markers; "
            + "an attempt whose process exited is INTERRUPTED; a committed step 4 whose data source "
            + "switch did not happen is recognized as COMPLETED on restart without repeating step 4 "
            + "(ticket 52 Q15). COMPLETED after initialization. Available before initialization.")
    @GetMapping("/setup")
    public Result<SetupStateVO> getSetupState() {

        return Result.success(setup.state());
    }

    /**
     * 只读检查拟用目录是否可创建、接续或接入规划空间。
     *
     * @param request 待检查的路径
     * @return 位置类型、云同步提示及可用的接入信息
     * @throws com.planloom.common.exception.BusinessException 已完成初始化或路径不合法
     */
    @Operation(
        summary = "检查规划空间位置",
        description = "Web only and side-effect free: creates no directory, database, configuration, migration "
            + "history or any other file (an existing SQLite database is opened in a verified read-only"
            + " mode that creates no WAL or SHM file and still reads committed WAL content). POST "
            + "because the path is in the body; no Idempotency-Key. The location may start with ~ for "
            + "the user home; it is normalized by the backend without a shell, environment variables or"
            + " command substitution; a normalized path grants no file access by itself (ticket 52 "
            + "Q18).")
    @PostMapping("/setup/location-check")
    public Result<SetupLocationCheckVO> checkSetupLocation(
        @Valid @RequestBody SetupLocationDTO request) {

        return Result.success(setup.check(request.location()));
    }

    /**
     * 确认创建规划空间，持久化初始化参数后启动后台任务。
     *
     * @param request 规划空间位置、名称、业务时区与日界
     * @return 已启动或相同参数任务的当前进度
     * @throws com.planloom.common.exception.BusinessException 参数无效、位置变化、另有任务运行、初始化已完成或参数无法保存
     */
    @Operation(
        summary = "确认创建规划空间",
        description = "Web only; no Idempotency-Key (ticket 52 Q4). Re-checks the location on the server; it "
            + "must be EMPTY (otherwise 409 SETUP_LOCATION_CHANGED with the new check). Durably records"
            + " the parameters and the attempt before returning 200 IN_PROGRESS, then runs "
            + "CHECK_LOCATION, CREATE_SPACE, MIGRATE_SCHEMA and WRITE_INITIAL_CONFIG in the background "
            + "independent of this request and the page. Step 4 commits planning_space with "
            + "setup_completed_at, the operation record (START_SETUP or RESUME_SETUP with the real "
            + "channel), the first day boundary setting, the ten built-in activity tags with creation "
            + "revisions, schedule and repetition settings and snapshot_state in one write transaction "
            + "and is guarded against repetition. Business APIs open only after the data source is "
            + "switched and the database is usable. No snapshot is generated and no goal, task or AI "
            + "planning is started. A second call with the same parameters while running returns the "
            + "current state; different parameters or location return 409 SETUP_IN_PROGRESS.")
    @PostMapping("/setup")
    public Result<SetupStateVO> startSetup(
        @Valid @RequestBody StartSetupDTO request) {

        return Result.success(setup.start(request));
    }

    /**
     * 从记录的参数接续中断的初始化，或接入已完成初始化的同版本空间。
     *
     * @param request 待接续的规划空间路径
     * @return 当前初始化进度或完成状态
     * @throws com.planloom.common.exception.BusinessException 位置不可接续、参数无效、另有任务运行或初始化已完成
     */
    @Operation(
        summary = "继续初始化或重试",
        description = "Web only; no Idempotency-Key. Continues an INTERRUPTED or FAILED attempt at this "
            + "location (or an interrupted attempt found there by checkSetupLocation) with the "
            + "parameters recorded when it started. Completed steps are re-verified against the real "
            + "directory, database, Flyway history and initial data and are never repeated. An "
            + "interrupted schema upgrade resumes only with the confirmation bound to this planning "
            + "space and the same source and target versions (ticket 52 Q16.14). For an upgrade that "
            + "failed only at REMOVE_BACKUP it re-verifies the database version, integrity and the "
            + "backup and continues only the cleanup; a backup the user already removed is verified and"
            + " the adoption completes; nothing is backed up or migrated again.")
    @PostMapping("/setup/resume")
    public Result<SetupStateVO> resumeSetup(
        @Valid @RequestBody SetupLocationDTO request) {

        return Result.success(setup.resume(request.location()));
    }

    /**
     * 复核并接入请求指定的已有规划空间。
     *
     * @param request 已检查的规划空间路径及可选版本确认信息
     * @return 接入后的初始化状态
     * @throws com.planloom.common.exception.BusinessException 位置变化、数据库不兼容、已有任务或规划空间已经启用
     */
    @Operation(
        summary = "继续使用已有规划空间",
        description = "Web only; no Idempotency-Key. CURRENT: verified and adopted, returns COMPLETED. "
            + "UPGRADE_REQUIRED: requires confirmedUpgrade matching the current and target schema "
            + "versions (otherwise 409 PLANNING_SPACE_INCOMPATIBLE; a location or version that changed "
            + "since the check returns 409 SETUP_LOCATION_CHANGED and must be confirmed again), then "
            + "returns IN_PROGRESS and runs CHECK_LOCATION, BACKUP_DATABASE (VACUUM INTO a unique "
            + "temporary file, integrity checked), MIGRATE_SCHEMA (Flyway validate and migrate; never "
            + "clean or repair), VERIFY_DATABASE (integrity, foreign keys, structure) and REMOVE_BACKUP"
            + " in the background with other writes blocked. The space becomes usable only after the "
            + "backup is removed. A failed upgrade is FAILED with the recovery file path. When upgrade "
            + "and verification succeeded but the backup cannot be removed, the completed steps are "
            + "persisted and the state is FAILED at REMOVE_BACKUP with BACKUP_REMOVAL_FAILED and the "
            + "backup path (the page says the database was upgraded and the temporary backup is not "
            + "cleaned yet); business APIs stay closed while getHealth, getSetupState and resumeSetup "
            + "work, and resumeSetup only finishes the cleanup. There is no way to skip the cleanup, "
            + "and only the controlled backup recorded for this upgrade is ever removed. NEWER_THAN_APP"
            + " and UNREADABLE are refused with 409 PLANNING_SPACE_INCOMPATIBLE.")
    @PostMapping("/setup/existing")
    public Result<SetupStateVO> useExistingPlanningSpace(
        @Valid @RequestBody UseExistingPlanningSpaceDTO request) {

        return Result.success(setup.useExisting(request));
    }

    /**
     * 读取已启用规划空间的名称、本地路径和云同步提示。
     *
     * @return 当前规划空间的详细信息
     * @throws com.planloom.common.exception.BusinessException 规划空间尚未启用
     */
    @Operation(
        summary = "读取规划空间信息",
        description = "Web only. Name and the planning space, database, application and log directory paths "
            + "(each with path for copying and displayPath for display) and the cloud sync risk hint of"
            + " the planning space. Read only; no relocation. Paths are returned only by Web-only "
            + "operations.")
    @GetMapping("/planning-space")
    public Result<PlanningSpaceVO> getPlanningSpace() {

        return Result.success(setup.planningSpace());
    }
}
