package com.planloom.audit.service;

import com.planloom.audit.model.enums.HistoryEntityType;
import com.planloom.audit.model.vo.HistoryEntryVO;
import com.planloom.audit.model.vo.HistoryPageVO;
import java.util.List;

/**
 * 统一读取详情页的近期历史和完整历史页。
 *
 * @author silas
 * @since 2026-11-21
 */
public interface EntityHistoryService {
    /**
     * 读取白名单对象的变更历史。
     * 
     * @param type 对象类型
     * @param entityId 十进制实体 ID 或配置定位符
     * @param before 上一页游标
     * @param limit 分页大小
     * @return 操作历史及分页信息
     */
    public HistoryPageVO page(HistoryEntityType type, String entityId, String before, int limit);

    /**
     * 读取同一历史流的前两条。
     * 
     * @param type 对象类型
     * @param id 已读取的对象标识
     * @return 最近操作
     */
    public List<HistoryEntryVO> recent(HistoryEntityType type, long id);
}
