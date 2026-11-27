# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: task-execution-history.spec.ts >> 任务执行历史按完整业务日期分页，补录与浏览器加载保持顺序
- Location: web/tests/task-execution-history.spec.ts:11:1

# Error details

```
Error: expect(string).toMatchSnapshot(expected) failed

  @@ -1,10 +1,10 @@
   [
     {
       "width": 1440,
  -    "withinTolerance": true
  +    "withinTolerance": false
     },
     {
       "width": 1366,
  -    "withinTolerance": true
  +    "withinTolerance": false
     }
   ]


  Snapshot: s3-task-execution-history-formal.json

```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - banner [ref=f2e3]:
    - link "Planloom 首页" [ref=f2e4] [cursor=pointer]:
      - /url: /day
      - generic [ref=f2e5]: Planloom
    - navigation "主导航" [ref=f2e6]:
      - link "日计划" [ref=f2e7] [cursor=pointer]:
        - /url: /day
      - link "目标" [ref=f2e12] [cursor=pointer]:
        - /url: /goals
      - link "任务" [ref=f2e17] [cursor=pointer]:
        - /url: /tasks
      - link "作息" [ref=f2e21] [cursor=pointer]:
        - /url: /schedule
      - link "规则与决策" [ref=f2e24] [cursor=pointer]:
        - /url: /rules
      - link "统计" [ref=f2e29] [cursor=pointer]:
        - /url: /stats
    - generic [ref=f2e33]:
      - button "已连接，刷新状态" [ref=f2e34] [cursor=pointer]: 已连接
      - link "设置" [ref=f2e38] [cursor=pointer]:
        - /url: /settings
  - main [ref=f2e42]:
    - navigation "当前位置" [ref=f2e43]:
      - link "日计划 · 11月16日" [ref=f2e44] [cursor=pointer]:
        - /url: /day/2026-11-16
      - generic [aria-hidden] [ref=f2e45]: /
      - generic [ref=f2e46]: 刷 MySQL 面试题
    - generic [ref=f2e47]:
      - generic [ref=f2e48]:
        - heading "刷 MySQL 面试题" [level=1] [ref=f2e49]
        - generic [ref=f2e50]: 待办
      - generic "任务操作" [ref=f2e51]:
        - button "暂停任务" [ref=f2e52] [cursor=pointer]
        - button "取消任务" [ref=f2e53] [cursor=pointer]
        - button "确认任务完成" [ref=f2e54] [cursor=pointer]
        - button "更多操作" [ref=f2e55] [cursor=pointer]
      - generic [ref=f2e60]:
        - generic [ref=f2e61]: 学习
        - generic [ref=f2e63]: 优先级 高
        - generic [ref=f2e64]: 期限 2026-11-30
        - generic [ref=f2e67]: 已开始 · 首次执行 10月2日
    - generic [ref=f2e68]:
      - generic [ref=f2e69]:
        - generic [ref=f2e70]:
          - generic [ref=f2e71]:
            - heading "完成标准与执行详情" [level=2] [ref=f2e72]
            - generic [ref=f2e73]:
              - generic [ref=f2e74]: 确认完成后锁定
              - button "编辑执行详情" [ref=f2e75] [cursor=pointer]
          - generic [ref=f2e79]:
            - generic [ref=f2e80]:
              - term [ref=f2e81]: 完成标准
              - definition [ref=f2e82]: 50 道题全部独立作答，每题能讲清原理并写出示例 SQL；错题隔天重做全部正确
            - generic [ref=f2e83]:
              - term [ref=f2e84]: 范围
              - definition [ref=f2e85]: 《MySQL 面试题精选》第 1–50 题（保留原题、编号与完整回答要求）：索引与 B+ 树 1–15、事务锁与 MVCC 16–35、SQL 优化与执行计划 36–50
          - group [ref=f2e86]:
            - generic "资料与执行步骤" [ref=f2e87] [cursor=pointer]
        - generic [ref=f2e90]:
          - generic [ref=f2e91]:
            - heading "子任务与依赖" [level=2] [ref=f2e92]
            - generic [ref=f2e93]: 在 Goal Planning 维护关系
          - generic [ref=f2e94]:
            - heading "子任务 已完成 1 / 共 3" [level=3] [ref=f2e95]:
              - text: 子任务
              - generic [ref=f2e96]: 已完成 1 / 共 3
            - list [ref=f2e97]:
              - listitem [ref=f2e98]:
                - link "已完成 索引与 B+ 树（第 1–15 题） 1 小时 10 分" [ref=f2e99] [cursor=pointer]:
                  - /url: /tasks/2125928661076021249
                  - generic [ref=f2e100]: 已完成
                  - generic [ref=f2e101]: 索引与 B+ 树（第 1–15 题）
                  - generic [ref=f2e102]: 1 小时 10 分
              - listitem [ref=f2e105]:
                - link "待办 事务、锁与 MVCC（第 16–35 题） 未记录耗时" [ref=f2e106] [cursor=pointer]:
                  - /url: /tasks/2125928661130547201
                  - generic [ref=f2e107]: 待办
                  - generic [ref=f2e108]: 事务、锁与 MVCC（第 16–35 题）
                  - generic [ref=f2e109]: 未记录耗时
              - listitem [ref=f2e112]:
                - link "待办 SQL 优化与执行计划（第 36–50 题） 未记录耗时" [ref=f2e113] [cursor=pointer]:
                  - /url: /tasks/2125928661180878849
                  - generic [ref=f2e114]: 待办
                  - generic [ref=f2e115]: SQL 优化与执行计划（第 36–50 题）
                  - generic [ref=f2e116]: 未记录耗时
          - generic [ref=f2e119]:
            - heading "前置任务" [level=3] [ref=f2e120]
            - list [ref=f2e121]:
              - listitem [ref=f2e122]:
                - link "已完成 MySQL 索引原理 依赖已满足" [ref=f2e123] [cursor=pointer]:
                  - /url: /tasks/2125928660857917442
                  - generic [ref=f2e124]: 已完成
                  - generic [ref=f2e125]: MySQL 索引原理
                  - generic [ref=f2e126]: 依赖已满足
          - generic [ref=f2e129]:
            - heading "后续任务" [level=3] [ref=f2e130]
            - list [ref=f2e131]:
              - listitem [ref=f2e132]:
                - link "待办 阅读《高性能 MySQL》第 6 章 等待本任务完成" [ref=f2e133] [cursor=pointer]:
                  - /url: /tasks/2125928661222821889
                  - generic [ref=f2e134]: 待办
                  - generic [ref=f2e135]: 阅读《高性能 MySQL》第 6 章
                  - generic [ref=f2e136]: 等待本任务完成
        - generic [ref=f2e139]:
          - generic [ref=f2e140]:
            - heading "执行历史 45 天 · 本身累计 9 小时 40 分" [level=2] [ref=f2e141]
            - generic [ref=f2e142]: 执行状态与反馈在日计划中修改
          - generic [ref=f2e143]:
            - generic [ref=f2e144]:
              - strong [ref=f2e145]:
                - time [ref=f2e146]: 11月17日
              - generic [ref=f2e147]: 星期二
            - article [ref=f2e149]:
              - generic [ref=f2e150]:
                - strong [ref=f2e151]: 计划外活动
                - generic [ref=f2e152]: 翻页期间补录
                - generic [ref=f2e153]: 实际 未记录耗时
                - generic [ref=f2e154]: 估计进度 未填写
            - link "查看当日" [ref=f2e155] [cursor=pointer]:
              - /url: /day/2026-11-17
          - generic [ref=f2e156]:
            - generic [ref=f2e157]:
              - strong [ref=f2e158]:
                - time [ref=f2e159]: 11月16日
              - generic [ref=f2e160]: 星期一
            - article [ref=f2e162]:
              - generic [ref=f2e163]:
                - strong [ref=f2e164]: 计划项
                - generic [ref=f2e165]: 11:10–12:00 · 50 分钟
                - generic [ref=f2e166]: 未完成
                - generic [ref=f2e167]: 实际 45 分钟
                - generic [ref=f2e168]: 估计进度 40%
              - generic [ref=f2e169]:
                - generic [ref=f2e170]:
                  - term [ref=f2e171]: 执行时段
                  - definition [ref=f2e172]: 11:10—11:55
                - generic [ref=f2e173]:
                  - term [ref=f2e174]: 快捷反馈
                  - definition [ref=f2e175]: 时间不够
                - generic [ref=f2e176]:
                  - term [ref=f2e177]: 执行位置
                  - definition [ref=f2e178]: 讲到 MVCC
                - generic [ref=f2e179]:
                  - term [ref=f2e180]: 问题
                  - definition [ref=f2e181]: 间隙锁的加锁范围还不清楚
                - generic [ref=f2e182]:
                  - term [ref=f2e183]: 处置意愿
                  - definition [ref=f2e184]: 继续
                - generic [ref=f2e185]:
                  - term [ref=f2e186]: 备注
                  - definition [ref=f2e187]: 明天先做两道锁相关的题
            - link "查看当日" [ref=f2e188] [cursor=pointer]:
              - /url: /day/2026-11-16
          - generic [ref=f2e189]:
            - generic [ref=f2e190]:
              - strong [ref=f2e191]:
                - time [ref=f2e192]: 11月15日
              - generic [ref=f2e193]: 星期日
            - article [ref=f2e195]:
              - generic [ref=f2e196]:
                - strong [ref=f2e197]: 计划项
                - generic [ref=f2e198]: 11:10–12:00 · 50 分钟
                - generic [ref=f2e199]: 未完成
                - generic [ref=f2e200]: 实际 45 分钟
                - generic [ref=f2e201]: 估计进度 25%
              - generic [ref=f2e202]:
                - generic [ref=f2e203]:
                  - term [ref=f2e204]: 执行时段
                  - definition [ref=f2e205]: 11:10—11:55
                - generic [ref=f2e206]:
                  - term [ref=f2e207]: 执行位置
                  - definition [ref=f2e208]: 第 16 题
                - generic [ref=f2e209]:
                  - term [ref=f2e210]: 处置意愿
                  - definition [ref=f2e211]: 继续
            - link "查看当日" [ref=f2e212] [cursor=pointer]:
              - /url: /day/2026-11-15
          - generic [ref=f2e213]:
            - generic [ref=f2e214]:
              - strong [ref=f2e215]:
                - time [ref=f2e216]: 11月13日
              - generic [ref=f2e217]: 星期五
            - article [ref=f2e219]:
              - generic [ref=f2e220]:
                - strong [ref=f2e221]: 计划外活动
                - generic [ref=f2e222]: 21:00—21:30 · 看 MySQL 锁的文章
                - generic [ref=f2e223]: 实际 30 分钟
                - generic [ref=f2e224]: 估计进度 未填写
              - generic [ref=f2e226]:
                - term [ref=f2e227]: 执行时段
                - definition [ref=f2e228]: 21:00—21:30
            - link "查看当日" [ref=f2e229] [cursor=pointer]:
              - /url: /day/2026-11-13
          - generic [ref=f2e230]:
            - generic [ref=f2e231]:
              - strong [ref=f2e232]:
                - time [ref=f2e233]: 11月12日
              - generic [ref=f2e234]: 星期四
            - article [ref=f2e236]:
              - generic [ref=f2e237]:
                - strong [ref=f2e238]: 计划项
                - generic [ref=f2e239]: 19:30–20:20 · 50 分钟
                - generic [ref=f2e240]: 已完成
                - generic [ref=f2e241]: 实际 50 分钟
                - generic [ref=f2e242]: 估计进度 10%
              - generic [ref=f2e243]:
                - generic [ref=f2e244]:
                  - term [ref=f2e245]: 执行时段
                  - definition [ref=f2e246]: 19:30—20:20
                - generic [ref=f2e247]:
                  - term [ref=f2e248]: 执行位置
                  - definition [ref=f2e249]: 第 1–8 题
            - link "查看当日" [ref=f2e250] [cursor=pointer]:
              - /url: /day/2026-11-12
          - generic [ref=f2e251]:
            - generic [ref=f2e252]:
              - strong [ref=f2e253]:
                - time [ref=f2e254]: 11月10日
              - generic [ref=f2e255]: 星期二
            - article [ref=f2e257]:
              - generic [ref=f2e258]:
                - strong [ref=f2e259]: 计划外活动
                - generic [ref=f2e260]: 09:00—09:10 · 历史练习
                - generic [ref=f2e261]: 实际 10 分钟
                - generic [ref=f2e262]: 估计进度 未填写
              - generic [ref=f2e264]:
                - term [ref=f2e265]: 执行时段
                - definition [ref=f2e266]: 09:00—09:10
            - link "查看当日" [ref=f2e267] [cursor=pointer]:
              - /url: /day/2026-11-10
          - generic [ref=f2e268]:
            - generic [ref=f2e269]:
              - strong [ref=f2e270]:
                - time [ref=f2e271]: 11月9日
              - generic [ref=f2e272]: 星期一
            - article [ref=f2e274]:
              - generic [ref=f2e275]:
                - strong [ref=f2e276]: 计划外活动
                - generic [ref=f2e277]: 09:00—09:10 · 历史练习
                - generic [ref=f2e278]: 实际 10 分钟
                - generic [ref=f2e279]: 估计进度 未填写
              - generic [ref=f2e281]:
                - term [ref=f2e282]: 执行时段
                - definition [ref=f2e283]: 09:00—09:10
            - link "查看当日" [ref=f2e284] [cursor=pointer]:
              - /url: /day/2026-11-09
          - generic [ref=f2e285]:
            - generic [ref=f2e286]:
              - strong [ref=f2e287]:
                - time [ref=f2e288]: 11月8日
              - generic [ref=f2e289]: 星期日
            - article [ref=f2e291]:
              - generic [ref=f2e292]:
                - strong [ref=f2e293]: 计划外活动
                - generic [ref=f2e294]: 09:00—09:10 · 历史练习
                - generic [ref=f2e295]: 实际 10 分钟
                - generic [ref=f2e296]: 估计进度 未填写
              - generic [ref=f2e298]:
                - term [ref=f2e299]: 执行时段
                - definition [ref=f2e300]: 09:00—09:10
            - link "查看当日" [ref=f2e301] [cursor=pointer]:
              - /url: /day/2026-11-08
          - generic [ref=f2e302]:
            - generic [ref=f2e303]:
              - strong [ref=f2e304]:
                - time [ref=f2e305]: 11月7日
              - generic [ref=f2e306]: 星期六
            - article [ref=f2e308]:
              - generic [ref=f2e309]:
                - strong [ref=f2e310]: 计划外活动
                - generic [ref=f2e311]: 09:00—09:10 · 历史练习
                - generic [ref=f2e312]: 实际 10 分钟
                - generic [ref=f2e313]: 估计进度 未填写
              - generic [ref=f2e315]:
                - term [ref=f2e316]: 执行时段
                - definition [ref=f2e317]: 09:00—09:10
            - link "查看当日" [ref=f2e318] [cursor=pointer]:
              - /url: /day/2026-11-07
          - generic [ref=f2e319]:
            - generic [ref=f2e320]:
              - strong [ref=f2e321]:
                - time [ref=f2e322]: 11月6日
              - generic [ref=f2e323]: 星期五
            - article [ref=f2e325]:
              - generic [ref=f2e326]:
                - strong [ref=f2e327]: 计划外活动
                - generic [ref=f2e328]: 09:00—09:10 · 历史练习
                - generic [ref=f2e329]: 实际 10 分钟
                - generic [ref=f2e330]: 估计进度 未填写
              - generic [ref=f2e332]:
                - term [ref=f2e333]: 执行时段
                - definition [ref=f2e334]: 09:00—09:10
            - link "查看当日" [ref=f2e335] [cursor=pointer]:
              - /url: /day/2026-11-06
          - generic [ref=f2e336]:
            - generic [ref=f2e337]:
              - strong [ref=f2e338]:
                - time [ref=f2e339]: 11月5日
              - generic [ref=f2e340]: 星期四
            - article [ref=f2e342]:
              - generic [ref=f2e343]:
                - strong [ref=f2e344]: 计划外活动
                - generic [ref=f2e345]: 09:00—09:10 · 历史练习
                - generic [ref=f2e346]: 实际 10 分钟
                - generic [ref=f2e347]: 估计进度 未填写
              - generic [ref=f2e349]:
                - term [ref=f2e350]: 执行时段
                - definition [ref=f2e351]: 09:00—09:10
            - link "查看当日" [ref=f2e352] [cursor=pointer]:
              - /url: /day/2026-11-05
          - generic [ref=f2e353]:
            - generic [ref=f2e354]:
              - strong [ref=f2e355]:
                - time [ref=f2e356]: 11月4日
              - generic [ref=f2e357]: 星期三
            - article [ref=f2e359]:
              - generic [ref=f2e360]:
                - strong [ref=f2e361]: 计划外活动
                - generic [ref=f2e362]: 09:00—09:10 · 历史练习
                - generic [ref=f2e363]: 实际 10 分钟
                - generic [ref=f2e364]: 估计进度 未填写
              - generic [ref=f2e366]:
                - term [ref=f2e367]: 执行时段
                - definition [ref=f2e368]: 09:00—09:10
            - link "查看当日" [ref=f2e369] [cursor=pointer]:
              - /url: /day/2026-11-04
          - generic [ref=f2e370]:
            - generic [ref=f2e371]:
              - strong [ref=f2e372]:
                - time [ref=f2e373]: 11月3日
              - generic [ref=f2e374]: 星期二
            - generic [ref=f2e375]:
              - article [ref=f2e376]:
                - generic [ref=f2e377]:
                  - strong [ref=f2e378]: 计划外活动
                  - generic [ref=f2e379]: 09:00—09:10 · 历史练习
                  - generic [ref=f2e380]: 实际 10 分钟
                  - generic [ref=f2e381]: 估计进度 未填写
                - generic [ref=f2e383]:
                  - term [ref=f2e384]: 执行时段
                  - definition [ref=f2e385]: 09:00—09:10
              - article [ref=f2e386]:
                - generic [ref=f2e387]:
                  - strong [ref=f2e388]: 计划外活动
                  - generic [ref=f2e389]: 10:00—10:10 · 历史练习
                  - generic [ref=f2e390]: 实际 10 分钟
                  - generic [ref=f2e391]: 估计进度 未填写
                - generic [ref=f2e393]:
                  - term [ref=f2e394]: 执行时段
                  - definition [ref=f2e395]: 10:00—10:10
            - link "查看当日" [ref=f2e396] [cursor=pointer]:
              - /url: /day/2026-11-03
          - generic [ref=f2e397]:
            - generic [ref=f2e398]:
              - strong [ref=f2e399]:
                - time [ref=f2e400]: 11月2日
              - generic [ref=f2e401]: 星期一
            - article [ref=f2e403]:
              - generic [ref=f2e404]:
                - strong [ref=f2e405]: 计划外活动
                - generic [ref=f2e406]: 09:00—09:10 · 历史练习
                - generic [ref=f2e407]: 实际 10 分钟
                - generic [ref=f2e408]: 估计进度 未填写
              - generic [ref=f2e410]:
                - term [ref=f2e411]: 执行时段
                - definition [ref=f2e412]: 09:00—09:10
            - link "查看当日" [ref=f2e413] [cursor=pointer]:
              - /url: /day/2026-11-02
          - generic [ref=f2e414]:
            - generic [ref=f2e415]:
              - strong [ref=f2e416]:
                - time [ref=f2e417]: 11月1日
              - generic [ref=f2e418]: 星期日
            - article [ref=f2e420]:
              - generic [ref=f2e421]:
                - strong [ref=f2e422]: 计划外活动
                - generic [ref=f2e423]: 09:00—09:10 · 历史练习
                - generic [ref=f2e424]: 实际 10 分钟
                - generic [ref=f2e425]: 估计进度 未填写
              - generic [ref=f2e427]:
                - term [ref=f2e428]: 执行时段
                - definition [ref=f2e429]: 09:00—09:10
            - link "查看当日" [ref=f2e430] [cursor=pointer]:
              - /url: /day/2026-11-01
          - generic [ref=f2e431]:
            - generic [ref=f2e432]:
              - strong [ref=f2e433]:
                - time [ref=f2e434]: 10月31日
              - generic [ref=f2e435]: 星期六
            - article [ref=f2e437]:
              - generic [ref=f2e438]:
                - strong [ref=f2e439]: 计划外活动
                - generic [ref=f2e440]: 09:00—09:10 · 历史练习
                - generic [ref=f2e441]: 实际 10 分钟
                - generic [ref=f2e442]: 估计进度 未填写
              - generic [ref=f2e444]:
                - term [ref=f2e445]: 执行时段
                - definition [ref=f2e446]: 09:00—09:10
            - link "查看当日" [ref=f2e447] [cursor=pointer]:
              - /url: /day/2026-10-31
          - generic [ref=f2e448]:
            - generic [ref=f2e449]:
              - strong [ref=f2e450]:
                - time [ref=f2e451]: 10月30日
              - generic [ref=f2e452]: 星期五
            - article [ref=f2e454]:
              - generic [ref=f2e455]:
                - strong [ref=f2e456]: 计划外活动
                - generic [ref=f2e457]: 09:00—09:10 · 历史练习
                - generic [ref=f2e458]: 实际 10 分钟
                - generic [ref=f2e459]: 估计进度 未填写
              - generic [ref=f2e461]:
                - term [ref=f2e462]: 执行时段
                - definition [ref=f2e463]: 09:00—09:10
            - link "查看当日" [ref=f2e464] [cursor=pointer]:
              - /url: /day/2026-10-30
          - generic [ref=f2e465]:
            - generic [ref=f2e466]:
              - strong [ref=f2e467]:
                - time [ref=f2e468]: 10月29日
              - generic [ref=f2e469]: 星期四
            - article [ref=f2e471]:
              - generic [ref=f2e472]:
                - strong [ref=f2e473]: 计划外活动
                - generic [ref=f2e474]: 09:00—09:10 · 历史练习
                - generic [ref=f2e475]: 实际 10 分钟
                - generic [ref=f2e476]: 估计进度 未填写
              - generic [ref=f2e478]:
                - term [ref=f2e479]: 执行时段
                - definition [ref=f2e480]: 09:00—09:10
            - link "查看当日" [ref=f2e481] [cursor=pointer]:
              - /url: /day/2026-10-29
          - generic [ref=f2e482]:
            - generic [ref=f2e483]:
              - strong [ref=f2e484]:
                - time [ref=f2e485]: 10月28日
              - generic [ref=f2e486]: 星期三
            - article [ref=f2e488]:
              - generic [ref=f2e489]:
                - strong [ref=f2e490]: 计划外活动
                - generic [ref=f2e491]: 09:00—09:10 · 历史练习
                - generic [ref=f2e492]: 实际 10 分钟
                - generic [ref=f2e493]: 估计进度 未填写
              - generic [ref=f2e495]:
                - term [ref=f2e496]: 执行时段
                - definition [ref=f2e497]: 09:00—09:10
            - link "查看当日" [ref=f2e498] [cursor=pointer]:
              - /url: /day/2026-10-28
          - generic [ref=f2e499]:
            - generic [ref=f2e500]:
              - strong [ref=f2e501]:
                - time [ref=f2e502]: 10月27日
              - generic [ref=f2e503]: 星期二
            - article [ref=f2e505]:
              - generic [ref=f2e506]:
                - strong [ref=f2e507]: 计划外活动
                - generic [ref=f2e508]: 09:00—09:10 · 历史练习
                - generic [ref=f2e509]: 实际 10 分钟
                - generic [ref=f2e510]: 估计进度 未填写
              - generic [ref=f2e512]:
                - term [ref=f2e513]: 执行时段
                - definition [ref=f2e514]: 09:00—09:10
            - link "查看当日" [ref=f2e515] [cursor=pointer]:
              - /url: /day/2026-10-27
          - generic [ref=f2e516]:
            - generic [ref=f2e517]:
              - strong [ref=f2e518]:
                - time [ref=f2e519]: 10月26日
              - generic [ref=f2e520]: 星期一
            - article [ref=f2e522]:
              - generic [ref=f2e523]:
                - strong [ref=f2e524]: 计划外活动
                - generic [ref=f2e525]: 09:00—09:10 · 历史练习
                - generic [ref=f2e526]: 实际 10 分钟
                - generic [ref=f2e527]: 估计进度 未填写
              - generic [ref=f2e529]:
                - term [ref=f2e530]: 执行时段
                - definition [ref=f2e531]: 09:00—09:10
            - link "查看当日" [active] [ref=f2e532] [cursor=pointer]:
              - /url: /day/2026-10-26
          - generic [ref=f2e534]:
            - generic [ref=f2e535]: 已显示 21 个日期，共 45 个
            - button "加载更多" [ref=f2e536] [cursor=pointer]
      - complementary "投入、目标归属及任务属性" [ref=f2e537]:
        - generic [ref=f2e538]:
          - heading "投入" [level=2] [ref=f2e539]
          - generic [ref=f2e540]:
            - generic [ref=f2e541]:
              - term [ref=f2e542]: 预计耗时
              - definition [ref=f2e543]: 6 小时
            - generic [ref=f2e544]:
              - term [ref=f2e545]: 本身累计
              - definition [ref=f2e546]: 9 小时 40 分
            - generic [ref=f2e547]:
              - term [ref=f2e548]: 含子任务累计
              - definition [ref=f2e549]: 10 小时 50 分
          - generic [ref=f2e550]:
            - generic [ref=f2e551]:
              - generic [ref=f2e552]: 最近一次估计进度
              - strong [ref=f2e553]: 40%
              - time [ref=f2e554]: 11月16日
            - generic [ref=f2e555]: 进度为单次自评。100% 后仍须确认完成。
        - generic [ref=f2e556]:
          - heading "目标归属" [level=2] [ref=f2e557]
          - list [ref=f2e558]:
            - listitem [ref=f2e559]:
              - generic [ref=f2e562]:
                - link "Java 后端" [ref=f2e563] [cursor=pointer]:
                  - /url: /goals/2125928660396544002
                - generic [ref=f2e564]: 阶段：面试准备（进行中）
              - generic [ref=f2e565]: 进行中
            - listitem [ref=f2e566]:
              - generic [ref=f2e569]:
                - link "数据库专项" [ref=f2e570] [cursor=pointer]:
                  - /url: /goals/2125928660744671234
                - generic [ref=f2e571]: 未指定阶段或里程碑
              - generic [ref=f2e572]: 进行中
          - paragraph [ref=f2e573]: 可排程：任务为待办，2 条归属路径有效
          - generic [ref=f2e577]:
            - generic [ref=f2e578]: 历史投入按执行时段发生时的归属统计
            - button "更正历史归属" [ref=f2e579] [cursor=pointer]
        - generic [ref=f2e580]:
          - heading "复习" [level=2] [ref=f2e581]
          - generic [ref=f2e583]:
            - term [ref=f2e584]: 需要复习
            - definition [ref=f2e585]: 是
          - generic [ref=f2e586]: 确认任务完成后开启复习序列，并锁定「需要复习」。
          - group [ref=f2e587]:
            - generic "查看复习间隔" [ref=f2e588] [cursor=pointer]
        - group [ref=f2e591]:
          - generic "任务属性与编辑" [ref=f2e592] [cursor=pointer]
        - generic [ref=f2e595]:
          - heading "变更历史" [level=2] [ref=f2e596]
          - list [ref=f2e597]:
            - listitem [ref=f2e598]:
              - generic [ref=f2e599]:
                - time [ref=f2e600]: 11月16日 22:00
                - generic [aria-hidden] [ref=f2e601]: ·
                - generic [ref=f2e602]: AI 经 MCP
              - paragraph [ref=f2e603]: 创建任务「SQL 优化与执行计划（第 36–50 题）」
            - listitem [ref=f2e604]:
              - generic [ref=f2e605]:
                - time [ref=f2e606]: 11月16日 22:00
                - generic [aria-hidden] [ref=f2e607]: ·
                - generic [ref=f2e608]: AI 经 MCP
              - paragraph [ref=f2e609]: 创建任务「事务、锁与 MVCC（第 16–35 题）」
          - button "查看全部" [ref=f2e610] [cursor=pointer]
```

# Test source

```ts
  43  |     const response = await page.request.get(path + query, { headers })
  44  |     const data = await response.json()
  45  |     return { status: response.status(), code: data.code, data: data.data as History }
  46  |   }
  47  |   const first = await list()
  48  |   if (!first.data) throw new Error(JSON.stringify(first))
  49  |   const max = await list('?limit=30')
  50  |   const from = (before: string) => '?' + new URLSearchParams({ before })
  51  |   const bad = await Promise.all([list('?limit=31'), list('?limit=0'), list('?before=2026-11-16')])
  52  |   const forbidden = await list('', { Authorization: 'Bearer ' + await service.mcpToken() })
  53  |   const missing = await page.request.get(service.url + '/api/tasks/1/execution-history', { headers: web })
  54  |   const detail = (await (await page.request.get(service.url + '/api/tasks/' + taskId, { headers: web })).json()).data as TaskDetail
  55  |   await service.setClock('2026-11-17T14:00:00Z')
  56  |   const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  57  |   const write = await page.request.post(service.url + '/api/days/2026-11-17/unplanned-activities', {
  58  |     headers: { ...web, Origin: service.url, 'X-XSRF-TOKEN': decodeURIComponent(csrf.value), 'Idempotency-Key': 'history-newest' },
  59  |     data: { name: '翻页期间补录', taskId, activityTagId: study },
  60  |   })
  61  |   if (!write.ok()) throw new Error(await write.text())
  62  |   const second = await list(from(first.data.nextCursor!))
  63  |   const third = await list(from(second.data.nextCursor!))
  64  |   const last = await list(from(third.data.nextCursor!))
  65  |   const startAfterRecent = await list(from(detail.executionHistoryNextCursor!))
  66  |   const dateDigest = (history: History) => ({
  67  |     count: history.items.length, total: history.total, from: history.items[0]?.businessDate,
  68  |     to: history.items.at(-1)?.businessDate, more: history.nextCursor !== null,
  69  |   })
  70  | 
  71  |   await page.goto(service.url + '/day/2026-11-16')
  72  |   await page.getByRole('link', { name: '刷 MySQL 面试题', exact: true }).click()
  73  |   await page.getByRole('heading', { name: '刷 MySQL 面试题', exact: true }).waitFor()
  74  |   const more = page.getByRole('button', { name: '加载更多', exact: true })
  75  |   await more.waitFor()
  76  |   const layouts = []
  77  |   const formal = []
  78  |   for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  79  |     await page.setViewportSize(viewport)
  80  |     await page.evaluate(() => document.fonts.ready)
  81  |     const folder = viewport.width === 1440 ? 'formal' : 'narrow-formal'
  82  |     const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder
  83  |       + '/task-detail_变体_执行历史_加载更多.png', import.meta.url))
  84  |     const region = { top: 56, bottom: viewport.height }
  85  |     const result = await componentEvidence(info, '任务执行历史-' + viewport.width,
  86  |       await page.screenshot({ animations: 'disabled' }), reference, region, region)
  87  |     layouts.push({ width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) })
  88  |     formal.push({ width: viewport.width, withinTolerance: result.differingPixels <= 7_000 })
  89  |   }
  90  | 
  91  |   const loading = Promise.withResolvers<void>()
  92  |   const pattern = '**/execution-history?*'
  93  |   await page.route(pattern, async route => {
  94  |     await loading.promise
  95  |     await route.abort('failed')
  96  |   }, { times: 1 })
  97  |   const history = page.locator('.task-history-day time')
  98  |   await more.focus()
  99  |   await page.keyboard.press('Enter')
  100 |   const pending = page.getByRole('button', { name: '正在加载…', exact: true })
  101 |   await pending.waitFor()
  102 |   const shownWhileLoading = await history.count()
  103 |   const loadingFocus = await pending.evaluate(node => node === document.activeElement)
  104 |   loading.resolve()
  105 |   const error = await page.getByRole('alert').innerText()
  106 |   const shownAfterError = await history.count()
  107 |   const retry = page.getByRole('button', { name: '重试', exact: true })
  108 |   const retryFocus = await retry.evaluate(node => node === document.activeElement)
  109 |   await retry.click()
  110 |   await more.waitFor()
  111 |   const browser = await history.allTextContents()
  112 |   const previousTask = new URL(page.url()).pathname
  113 |   const recentLink = page.locator('.task-history-day').last().getByRole('link', { name: '查看当日', exact: true })
  114 |   const dayPath = await recentLink.getAttribute('href')
  115 |   await recentLink.scrollIntoViewIfNeeded()
  116 |   await recentLink.focus()
  117 |   const viewedAt = await page.evaluate(() => window.scrollY)
  118 |   await page.keyboard.press('Enter')
  119 |   await page.waitForURL(service.url + dayPath)
  120 |   const targetDay = new URL(page.url()).pathname
  121 |   await page.goBack()
  122 |   const returned = page.locator('.task-history-day').getByRole('link', { name: '查看当日', exact: true }).and(page.locator(`a[href="${dayPath}"]`))
  123 |   await returned.waitFor()
  124 |   const afterReturn = await returned.evaluate(async (link, at) => {
  125 |     await new Promise(requestAnimationFrame)
  126 |     await new Promise(requestAnimationFrame)
  127 |     const bounds = link.getBoundingClientRect()
  128 |     return { scrolled: scrollY > 0, sameScroll: Math.abs(scrollY - at) < 1,
  129 |       focused: link === document.activeElement, visible: bounds.top >= 0 && bounds.bottom <= innerHeight }
  130 |   }, viewedAt)
  131 |   expect(JSON.stringify({ loadingFocus, retryFocus, destinationWasOriginalDate: dayPath === targetDay, sameTask: new URL(page.url()).pathname === previousTask,
  132 |     sameLoadedDates: await history.count() === browser.length, afterReturn }, null, 2) + '\n').toMatchSnapshot('task-execution-history-return.json')
  133 |   expect(JSON.stringify({
  134 |     first: dateDigest(first.data), max: dateDigest(max.data),
  135 |     following: [second, third, last].map(row => dateDigest(row.data)),
  136 |     uniqueDates: new Set([first, second, third, last].flatMap(row => row.data.items.map(day => day.businessDate))).size,
  137 |     sameDate: first.data.items.find(day => day.businessDate === '2026-11-03')?.entries.length,
  138 |     historyStart: startAfterRecent.data.items[0]?.businessDate,
  139 |     detail: [detail.recentExecutionDays.length, detail.executionDayCount, detail.investment.ownActualSeconds],
  140 |     invalid: [...bad, forbidden].map(row => [row.status, row.code]), missing: missing.status(), shownWhileLoading, shownAfterError, error, browser, layouts,
  141 |   }, null, 2) + '\n').toMatchSnapshot('s3-task-execution-history.json')
  142 |   if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
> 143 |     expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('s3-task-execution-history-formal.json')
      |                                                    ^ Error: expect(string).toMatchSnapshot(expected) failed
  144 |   }
  145 | })
  146 | 
```