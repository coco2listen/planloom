-- 在提交给 macOS 前记录发送机会，以免重启或业务时钟回拨导致同一执行对象重复提醒。
CREATE TABLE execution_deadline_notice (
  carrier_key TEXT PRIMARY KEY NOT NULL
);
