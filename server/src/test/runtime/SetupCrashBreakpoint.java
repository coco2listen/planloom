import com.sun.jdi.Bootstrap;
import com.sun.jdi.Field;
import com.sun.jdi.ObjectReference;
import com.sun.jdi.StringReference;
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
            case "MIGRATION" -> "org.flywaydb.core.internal.sqlscript.DefaultSqlScriptExecutor";
            case "CLOCK" -> "com.planloom.settings.service.impl.BusinessDaySettingsServiceImpl";
            default -> "com.planloom.setup.service.impl.WorkspaceDatabase";
        };
        boolean continueProcess = mode.equals("CONCURRENT") || mode.equals("CLOCK");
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
                if (mode.equals("MIGRATION")) {
                    checkpoint = false;
                    if (method.equals("executeStatement")) {
                        ObjectReference statement =
                                (ObjectReference) entered.thread().frame(0).getArgumentValues().get(2);
                        Field field = statement.referenceType().fieldByName("sql");
                        if (field != null && statement.getValue(field) instanceof StringReference sql) {
                            checkpoint = sql.value().contains("CREATE TABLE field_revision");
                        }
                    }
                } else {
                    checkpoint = switch (mode) {
                        case "CLOCK" -> method.equals("read") && entered.method().signature().startsWith("(Z)");
                        case "CONCURRENT" -> method.equals("migrate");
                        default -> method.equals("activate");
                    };
                }
                if (checkpoint) {
                    System.out.println("PAUSED " + mode);
                    System.out.flush();
                    System.in.read();
                    if (continueProcess) {
                        vm.dispose();
                    }
                    return;
                }
            }
            events.resume();
        }
    }
}
