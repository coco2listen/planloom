import com.sun.jdi.Bootstrap;
import com.sun.jdi.Field;
import com.sun.jdi.ObjectReference;
import com.sun.jdi.StringReference;
import com.sun.jdi.VMDisconnectedException;
import com.sun.jdi.VirtualMachine;
import com.sun.jdi.connect.AttachingConnector;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.event.Event;
import com.sun.jdi.event.EventSet;
import com.sun.jdi.event.MethodEntryEvent;
import com.sun.jdi.request.EventRequest;
import com.sun.jdi.request.MethodEntryRequest;
import java.util.Map;

/**
 * 为打包版初始化和业务时钟测试挂起目标进程中的指定操作。
 *
 * @author silas
 * @since 2026-11-20
 */
class SetupCrashBreakpoint {
    public static void main(String... arguments) throws Exception {
        String mode = arguments[1];
        String type = switch (mode) {
            case "MIGRATION", "UPGRADE_MIGRATION" -> "org.flywaydb.core.internal.sqlscript.DefaultSqlScriptExecutor";
            case "UPGRADE_CLEANUP", "UPGRADE_RESERVATION" -> "com.planloom.setup.service.impl.WorkspaceUpgrade";
            case "CLOCK" -> "com.planloom.settings.service.impl.BusinessDaySettingsServiceImpl";
            default -> "com.planloom.setup.service.impl.WorkspaceDatabase";
        };
        boolean continueProcess = switch (mode) {
            case "CONCURRENT", "CLOCK", "UPGRADE_PROGRESS", "UPGRADE_CLEANUP", "UPGRADE_BACKUP",
                "UPGRADE_MIGRATION", "UPGRADE_POST_MIGRATION", "UPGRADE_RESERVATION" -> true;
            default -> false;
        };
        AttachingConnector attach = Bootstrap.virtualMachineManager().attachingConnectors().stream()
                .filter(connector -> connector.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
        Map<String, Connector.Argument> parameters = attach.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(arguments[0]);
        parameters.get("timeout").setValue("10000");
        VirtualMachine vm = attach.attach(parameters);
        MethodEntryRequest request = vm.eventRequestManager().createMethodEntryRequest();
        request.addClassFilter(type);
        request.setSuspendPolicy(continueProcess
                ? EventRequest.SUSPEND_EVENT_THREAD : EventRequest.SUSPEND_ALL);
        request.enable();
        System.out.println("ARMED");
        System.out.flush();

        while (true) {
            EventSet events = vm.eventQueue().remove(30000);
            if (events == null) {
                vm.dispose();
                throw new IllegalStateException("No requested setup checkpoint");
            }
            for (Event event : events) {
                if (!(event instanceof MethodEntryEvent entered)) {
                    continue;
                }
                String method = entered.method().name();
                boolean checkpoint;
                if (mode.equals("MIGRATION") || mode.equals("UPGRADE_MIGRATION")) {
                    checkpoint = false;
                    if (method.equals("executeStatement")) {
                        ObjectReference statement =
                                (ObjectReference) entered.thread().frame(0).getArgumentValues().get(2);
                        Field field = statement.referenceType().fieldByName("sql");
                        if (field != null && statement.getValue(field) instanceof StringReference sql) {
                            checkpoint = sql.value().contains(mode.equals("MIGRATION")
                                    ? "CREATE TABLE field_revision" : "INSERT INTO upgrade_fixture");
                        }
                    }
                } else {
                    checkpoint = switch (mode) {
                        case "CLOCK" -> method.equals("read") && entered.method().signature().startsWith("(Z)");
                        case "CONCURRENT" -> method.equals("migrate");
                        case "UPGRADE_PROGRESS" -> method.equals("upgrade");
                        case "UPGRADE_BACKUP" -> method.equals("backup");
                        case "UPGRADE_CLEANUP" -> method.equals("removeBackup");
                        case "UPGRADE_POST_MIGRATION" -> method.equals("verifyUpgrade");
                        case "UPGRADE_RESERVATION" -> method.equals("save") && hasReservedBackup(entered);
                        default -> method.equals("activate");
                    };
                }
                if (checkpoint) {
                    System.out.println("PAUSED " + mode);
                    System.out.flush();
                    System.in.read();
                    if (continueProcess) {
                        try {
                            vm.dispose();
                        } catch (VMDisconnectedException ignored) {
                            // 进程中断场景会先结束目标，再释放调试器。
                        }
                    }
                    return;
                }
            }
            events.resume();
        }
    }

    private static boolean hasReservedBackup(MethodEntryEvent entered) throws Exception {
        ObjectReference upgrade = (ObjectReference) entered.thread().frame(0).getArgumentValues().get(1);
        Field backupKey = upgrade.referenceType().fieldByName("backupKey");
        return upgrade.getValue(backupKey) instanceof StringReference;
    }
}
