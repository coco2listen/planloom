package probe.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import probe.Item;

public interface ItemMapper extends BaseMapper<Item> {
    @Select("PRAGMA journal_mode")
    String journalMode();

    @Select("PRAGMA foreign_keys")
    int foreignKeys();

    @Select("PRAGMA busy_timeout")
    int busyTimeout();

    @Select("PRAGMA query_only")
    int queryOnly();

    @Select("SELECT n FROM counter WHERE id = 1")
    int counter();

    @Update("UPDATE counter SET n = n + 1 WHERE id = 1")
    int incrementCounter();

    @Insert("INSERT INTO child(item_id) VALUES (#{itemId})")
    int insertChild(long itemId);

    @Select("SELECT count(*) FROM child")
    int childCount();
}
