import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import org.flywaydb.core.Flyway;

/**
 * 从打包后的迁移资源准备指定版本的数据库。
 *
 * @author silas
 * @since 2026-11-21
 */
class WorkspaceStartupFixture {
    public static void main(String[] args) throws Exception {
        String url = "jdbc:sqlite:" + args[0];
        Flyway.configure().dataSource(url, null, null).target(args[1]).load().migrate();
        try (Connection connection = DriverManager.getConnection(url);
            Statement statement = connection.createStatement()) {
            statement.executeUpdate("INSERT INTO goal(id,name,created_at,updated_at) VALUES(11,'旧目标',1,1)");
            if (Integer.parseInt(args[1]) < 7) {
                statement.executeUpdate("INSERT INTO snapshot_state(id,updated_at) VALUES(1,1)");
            }
        }
    }

}
