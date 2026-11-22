import com.sun.jdi.Bootstrap;
import com.sun.jdi.VMDisconnectedException;
import com.sun.jdi.VirtualMachine;
import com.sun.jdi.connect.AttachingConnector;
import com.sun.jdi.connect.Connector;
import com.sun.jdi.event.Event;
import com.sun.jdi.event.EventSet;
import com.sun.jdi.event.MethodEntryEvent;
import com.sun.jdi.request.EventRequest;
import com.sun.jdi.request.MethodEntryRequest;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.Map;
import org.flywaydb.core.Flyway;

/**
 * 准备真实 V1 数据库，或在已打包服务的启动操作中挂起进程。
 *
 * @author silas
 * @since 2026-11-21
 */
class WorkspaceStartupFixture {
    public static void main(String[] args) throws Exception {
        if (args[0].equals("legacy")) {
            legacy(args[1]);
        } else {
            pause(args[0], args[1]);
        }
    }

    private static void legacy(String file) throws Exception {
        String url = "jdbc:sqlite:" + file;
        Flyway.configure().dataSource(url, null, null).target("1").load().migrate();
        try (Connection connection = DriverManager.getConnection(url);
            Statement statement = connection.createStatement()) {
            statement.executeUpdate("INSERT INTO goal(id,name,created_at,updated_at) VALUES(11,'旧目标',1,1)");
        }
    }

    private static void pause(String mode, String port) throws Exception {
        AttachingConnector attach = Bootstrap.virtualMachineManager().attachingConnectors().stream()
            .filter(connector -> connector.name().equals("com.sun.jdi.SocketAttach")).findFirst().orElseThrow();
        Map<String, Connector.Argument> parameters = attach.defaultArguments();
        parameters.get("hostname").setValue("127.0.0.1");
        parameters.get("port").setValue(port);
        parameters.get("timeout").setValue("10000");
        System.err.println("ATTACH " + port);
        VirtualMachine vm = attach.attach(parameters);
        System.err.println("ATTACHED " + vm.name());
        MethodEntryRequest request = vm.eventRequestManager().createMethodEntryRequest();
        String suffix = mode.equals("move-copy") ? "WorkspaceFiles" : "WorkspaceDatabase";
        request.addClassFilter("com.planloom.setup.service.impl." + suffix);
        request.setSuspendPolicy(EventRequest.SUSPEND_ALL);
        request.enable();
        System.err.println("ENABLED");
        vm.resume();
        System.err.println("RESUMED");

        int seen = 0;
        while (true) {
            EventSet events = vm.eventQueue().remove(20000);
            if (events == null) {
                vm.dispose();
                throw new IllegalStateException("No requested startup checkpoint");
            }
            for (Event event : events) {
                System.err.println("EVENT " + event);
                if (!(event instanceof MethodEntryEvent entered)) {
                    continue;
                }
                String method = entered.method().name();
                if (method.equals("verifyUpgrade")) {
                    seen++;
                }
                if (checkpoint(mode, method, seen)) {
                    System.out.println("PAUSED " + mode);
                    System.out.flush();
                    System.in.read();
                    try {
                        vm.dispose();
                    } catch (VMDisconnectedException ignored) {
                        // SIGKILL 后连接已经断开。
                    }
                    return;
                }
            }
            events.resume();
        }
    }

    private static boolean checkpoint(String mode, String method, int seen) {
        return switch (mode) {
            case "upgrade" -> method.equals("upgrade");
            case "move-copy" -> method.equals("copySnapshots");
            case "move-published" -> method.equals("verifyUpgrade") && seen == 2;
            default -> false;
        };
    }
}
