package probe;

import static org.assertj.core.api.Assertions.assertThat;

import cn.hutool.core.bean.BeanUtil;
import cn.hutool.core.collection.CollUtil;
import cn.hutool.core.convert.Convert;
import cn.hutool.core.date.DateUtil;
import cn.hutool.core.io.FileUtil;
import cn.hutool.core.util.IdUtil;
import cn.hutool.core.util.ReflectUtil;
import cn.hutool.core.util.StrUtil;
import java.io.File;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class HutoolTest {
    @Test
    void hutoolCoreOnJava25() throws Exception {
        System.out.println("PROBE hutool java=" + System.getProperty("java.version"));
        assertThat(StrUtil.format("{}-{}", "a", 1)).isEqualTo("a-1");
        assertThat(StrUtil.isBlank("  ")).isTrue();
        assertThat(CollUtil.newArrayList(1, 2, 3)).containsExactly(1, 2, 3);
        assertThat(Convert.toInt("42")).isEqualTo(42);
        assertThat(Convert.toList(Integer.class, "1,2,3")).containsExactly(1, 2, 3);
        assertThat(IdUtil.fastSimpleUUID()).hasSize(32);
        assertThat(DateUtil.parse("2026-11-15 10:00:00").year()).isEqualTo(2026);
        Item a = new Item();
        a.setName("n");
        Item b = BeanUtil.copyProperties(a, Item.class);
        assertThat(b.getName()).isEqualTo("n");
        Map<String, Object> m = BeanUtil.beanToMap(a);
        assertThat(m).containsEntry("name", "n");
        assertThat(ReflectUtil.getFieldValue(a, "name")).isEqualTo("n");
        ReflectUtil.setFieldValue(a, "name", "m");
        assertThat(a.getName()).isEqualTo("m");
        File f = File.createTempFile("hutool", ".txt");
        FileUtil.writeUtf8String("你好", f);
        assertThat(FileUtil.readUtf8String(f)).isEqualTo("你好");
        assertThat(FileUtil.mainName(f)).startsWith("hutool");
        List<String> lines = FileUtil.readUtf8Lines(f);
        assertThat(lines).containsExactly("你好");
        FileUtil.del(f);
        System.out.println("PROBE hutool calls ok");
    }
}
