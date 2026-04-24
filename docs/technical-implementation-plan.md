# Trouvaile 技术实现方案

## 产品定位

Trouvaile 用于记录生活里的平凡事件。那些每天度过的所谓日常，实际上可能是接连不断的奇迹。

产品核心不是做一个传统记事本，而是用时间轴展示生活事件，并把所有创建、编辑、删除、筛选动作交给 AI chat 完成。UI 只负责展示、浏览和反馈操作结果。

## 当前项目状态

当前项目是一个 TanStack Start starter，已经具备这些基础能力：

- TypeScript + React + TanStack Start
- TanStack Router 文件路由
- TanStack Query 集成
- Drizzle ORM + Postgres/Neon 连接入口
- Better Auth 登录、注册、session 管理
- shadcn/ui 基础组件
- Tailwind CSS v4
- 受保护路由结构 `_auth`
- guest-only 路由结构 `_guest`

当前还没有实现：

- 事件业务表
- timeline 主界面
- AI chat modal
- mini agent loop
- MCP server
- memory 存储
- 事件 CRUD 能力

## 技术栈

核心栈：

- TanStack Start
- TanStack Router
- TanStack Query
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- lucide-react
- Drizzle ORM
- Neon Postgres
- Better Auth

AI 和协议层：

- OpenAI Responses API 或同等模型接口
- MCP server
- 服务端 mini agent loop

部署建议：

- MVP 优先使用 Vercel、Railway 或 Fly.io
- 不建议因为本地文件系统问题就默认选择 Cloudflare
- Cloudflare Workers 可以作为后续方案，但需要额外确认 Node API、SSE、MCP HTTP、Better Auth、OpenAI SDK 的运行环境兼容

Memory 的存储策略：

- Markdown 是内容格式
- Neon 是持久化存储
- 不依赖生产环境本地文件系统

## 总体架构

```text
Browser
  -> TanStack Start route
  -> Timeline UI
  -> TanStack Query
  -> server function
  -> Drizzle
  -> Neon

Browser
  -> AI Chat Modal
  -> chat server function / API route
  -> mini agent loop
  -> MCP client
  -> MCP server
  -> MCP event tools
  -> event repository
  -> Drizzle
  -> Neon
```

关键原则：

- UI 只做展示，不提供传统事件 CRUD 表单
- AI 是所有用户操作入口
- Agent 不直接操作数据库
- Agent 只通过 MCP server 调用既定 tools
- MCP server 是事件 CRUD 的唯一写入口
- SQL 和 Drizzle 查询只存在 repository 层
- 所有数据访问必须带 userId 限定

## 路由规划

现有路由继续保留：

```text
/
/_guest/login
/_guest/signup
/_auth/app
/api/auth/$
```

建议规划：

```text
/
  公开首页，介绍产品并引导登录

/_guest/login
/_guest/signup
  登录和注册

/_auth/app
  登录后的 timeline 主界面

/api/auth/$
  Better Auth handler

/api/mcp
  MCP server endpoint

/api/chat 或 server function $sendChatMessage
  AI chat 入口
```

受保护页面继续放在 `_auth` 下。数据读取可以使用 server function + TanStack Query。所有敏感写操作必须在服务端重新校验 session。

## 数据库设计

### lifeEvent

记录用户生活事件。

```text
id                 text primary key
userId             text not null references user.id
content            text not null
occurredAt         timestamp not null
localDate          date not null
localTime          text
timezone           text not null
groupLabel         text
moodLabel          text
source             text not null default 'ai'
createdAt          timestamp not null default now()
updatedAt          timestamp not null default now()
deletedAt          timestamp
```

说明：

- `occurredAt` 使用 UTC timestamp，便于排序和跨时区处理
- `localDate` 保存用户本地日期，便于按月、按日筛选
- `localTime` 保存 `HH:mm`，便于展示用户输入的原始时间
- `timezone` 保存用户当前时区
- `groupLabel` 是分组标签
- `moodLabel` 是情绪标签
- 删除默认使用 soft delete

推荐索引：

```text
life_event_user_occurred_at_idx      (user_id, occurred_at desc)
life_event_user_local_date_idx       (user_id, local_date)
life_event_user_group_label_idx      (user_id, group_label)
life_event_user_mood_label_idx       (user_id, mood_label)
life_event_user_deleted_at_idx       (user_id, deleted_at)
```

### chatThread

保存用户对话线程。

```text
id          text primary key
userId      text not null references user.id
title       text
createdAt   timestamp not null default now()
updatedAt   timestamp not null default now()
```

### chatMessage

保存用户和 AI 的消息。

```text
id          text primary key
threadId    text not null references chat_thread.id
userId      text not null references user.id
role        text not null
content     text not null
metadata    jsonb
createdAt   timestamp not null default now()
```

`role` 可取：

```text
user
assistant
tool
system
```

### userMemory

用 Markdown 格式保存用户长期 memory。

```text
id          text primary key
userId      text not null references user.id unique
markdown    text not null
createdAt   timestamp not null default now()
updatedAt   timestamp not null default now()
```

Memory 内容示例：

```md
# User Memory

## Preferences

- 喜欢简洁的记录风格

## People

- 小林：大学朋友

## Tag Habits

- 常用 group：家人、朋友、工作、独处
- 常用 mood：平静、开心、疲惫、期待
```

Memory 只保存长期有用的信息，例如偏好、人物关系、常用标签。不要把每条事件全文写入 memory。

### eventOperationLog

记录 AI 或 MCP tool 对事件做过的操作。

```text
id            text primary key
userId        text not null references user.id
eventId       text
operation     text not null
input         jsonb not null
result        jsonb
createdAt     timestamp not null default now()
```

`operation` 可取：

```text
create
update
delete
list
filter
```

这张表用于审计、调试和未来做 undo。

## 目录规划

建议新增这些目录：

```text
src/features/timeline/
  timeline-page.tsx
  timeline-strip.tsx
  month-lane.tsx
  event-card.tsx
  date-marker.tsx
  timeline-query.ts
  timeline-types.ts

src/features/chat/
  ai-chat-button.tsx
  ai-chat-modal.tsx
  chat-message-list.tsx
  chat-input.tsx
  chat-query.ts
  chat-types.ts

src/lib/events/
  repository.server.ts
  functions.ts
  queries.ts
  validators.ts

src/lib/mcp/
  server.ts
  client.ts
  tools/
    events.ts
    memory.ts

src/lib/agent/
  agent.ts
  prompts.ts
  memory.ts
  loop.ts

src/lib/db/schema/
  auth.schema.ts
  events.schema.ts
  chat.schema.ts
  memory.schema.ts
  operation-log.schema.ts
  index.ts
```

## Timeline UI

Timeline 是主界面，放在 `/_auth/app`。

### 展示规则

- 默认展示当前月所有事件
- 支持左右滑动切换月份
- 接近边缘时预加载前后月份
- 事件用卡片展示
- 卡片展示内容、日期、时分、group、mood
- 中间用细线连接
- 每周日显示日期点
- 每周一显示日期文本
- 没有事件的月份展示简洁 empty state

### 数据加载

推荐按月份加载：

```text
$listTimelineEvents({
  month: "2026-04",
  timezone: "Asia/Shanghai",
  filters: {
    from,
    to,
    groupLabels,
    moodLabels
  }
})
```

前端使用 TanStack Query：

```text
queryKey: ["timeline", userId, month, filters]
```

月份切换时：

- 当前月直接显示
- 预取前一个月和后一个月
- 滑动结束后更新 URL search params

### URL search params

筛选状态建议放 URL，方便刷新和分享当前视图。

```text
/app?month=2026-04&group=朋友&mood=平静
```

AI 解析筛选条件后，返回结构化 filter。前端更新 URL，timeline query 自动重新请求。

## AI Chat 交互

页面右下角放悬浮 AI chat button。

### Button

视觉要求：

- 圆形
- 固定右下角
- 使用 lucide-react icon，例如 `SparklesIcon` 或 `BotIcon`
- 科幻感流动动效
- 可以用 `conic-gradient`、`blur`、`animate-spin` 实现外层光环

### Modal

点击 button 打开 AI chat input modal。

建议使用 shadcn 组件：

```bash
bun ui add dialog textarea scroll-area badge
```

Modal 内容：

```text
消息列表
AI streaming response
输入框
发送按钮
当前筛选摘要
最近一次操作结果
```

示例输入：

```text
帮我记录：今晚和朋友散步，感觉很轻松，分组放朋友，情绪是平静，时间是晚上 9 点。
```

示例输出：

```text
已记录到 2026-04-24 21:00。分组：朋友，情绪：平静。
```

## Mini Agent Loop

服务端内置 mini agent，用于和用户对话，并通过 MCP server 操作事件。

### 关键限制

Agent 不直接访问 Drizzle。

Agent 不直接拼 SQL。

Agent 不直接调用 repository。

Agent 只能通过 MCP client 调用 MCP server 提供的 tools。

### Loop 流程

```text
1. 校验用户 session
2. 读取用户 memory markdown
3. 读取最近 N 条 chat messages
4. 组合 system prompt、memory、用户消息
5. 调模型
6. 如果模型请求 tool：
   - 通过 MCP client 调 MCP server
   - MCP server 执行 tool
   - tool 内部调用 repository
   - 保存 operation log
7. 把 tool result 回传模型
8. 最多循环 5 次
9. 保存用户消息和 AI 回复
10. 必要时更新 memory markdown
11. 返回最终回答和可选 UI action
```

### Agent 输出

Agent response 建议包含：

```text
message
operations
filters
timelineInvalidation
memoryUpdated
```

示例：

```json
{
  "message": "已记录到 2026-04-24 21:00。分组：朋友，情绪：平静。",
  "operations": [
    {
      "type": "create_event",
      "eventId": "evt_123"
    }
  ],
  "timelineInvalidation": {
    "months": ["2026-04"]
  }
}
```

前端收到 `timelineInvalidation` 后，invalidate 对应 timeline query。

## MCP Server

本项目建议只实现 MCP server 作为事件操作入口，不再单独实现一套 agent tools。

这样可以保证：

- AI 操作事件时只走固定协议
- tool schema 清晰
- 输入可以统一校验
- 事件 CRUD 权限集中管理
- SQL 错误被限制在 repository 层
- 未来外部 MCP client 可以复用同一套能力

需要明确的是，MCP 是协议，不是安全边界本身。真正保证安全的是：

- MCP tool schema
- Zod input 校验
- repository 层固定 Drizzle 查询
- auth userId 限定
- soft delete
- operation log

### MCP tools

建议提供：

```text
events.create
events.update
events.delete
events.list
events.filter
events.get
memory.read
memory.update
```

### events.create

输入：

```json
{
  "content": "今晚和朋友散步",
  "occurredAt": "2026-04-24T13:00:00.000Z",
  "localDate": "2026-04-24",
  "localTime": "21:00",
  "timezone": "Asia/Shanghai",
  "groupLabel": "朋友",
  "moodLabel": "平静"
}
```

输出：

```json
{
  "eventId": "evt_123",
  "created": true
}
```

### events.update

输入：

```json
{
  "eventId": "evt_123",
  "patch": {
    "content": "今晚和朋友散步，聊了很多近况",
    "moodLabel": "放松"
  }
}
```

### events.delete

输入：

```json
{
  "eventId": "evt_123"
}
```

删除使用 soft delete。

### events.filter

输入：

```json
{
  "from": "2026-04-01",
  "to": "2026-04-30",
  "groupLabels": ["朋友"],
  "moodLabels": ["平静"]
}
```

输出：

```json
{
  "events": [],
  "filters": {
    "from": "2026-04-01",
    "to": "2026-04-30",
    "groupLabels": ["朋友"],
    "moodLabels": ["平静"]
  }
}
```

## Repository 层

Repository 只在服务端使用，文件建议命名为：

```text
src/lib/events/repository.server.ts
```

提供固定函数：

```text
createEvent(userId, input)
updateEvent(userId, eventId, patch)
softDeleteEvent(userId, eventId)
getEventById(userId, eventId)
listEvents(userId, filters)
listEventsByMonth(userId, month, timezone, filters)
```

所有函数必须带 `userId`。

禁止把模型输出直接拼成 SQL。

禁止把未校验 input 传给 repository。

## Auth 和权限

### 页面权限

`/_auth/route.tsx` 已经负责保护登录后页面。

### Server function 权限

任何读取用户数据的 server function 都要使用 `authMiddleware`。

任何写操作要使用 `freshAuthMiddleware`。

### MCP 权限

MCP server 每次请求都必须识别用户身份。

可选方案：

```text
方案 A：同站点内部 MCP
使用 Better Auth session cookie

方案 B：对外 MCP
使用用户创建的 scoped API key
```

MVP 推荐先做方案 A。

如果未来要开放外部 MCP client，再加 API key 表：

```text
mcpApiKey
- id
- userId
- keyHash
- name
- scopes
- createdAt
- lastUsedAt
- revokedAt
```

## 筛选功能

用户通过 AI 输入自然语言筛选。

示例：

```text
看看这个月所有和朋友有关、情绪比较平静的记录。
```

Agent 应该：

```text
1. 解析筛选条件
2. 调 MCP tool events.filter
3. 返回筛选摘要
4. 给前端返回结构化 filters
5. 前端更新 URL search params
6. timeline 重新加载
```

前端不需要做复杂筛选 UI。可以只展示当前筛选 chips，并允许一键清除。

## Prompt 设计

System prompt 应该明确：

```text
你是 Trouvaile 的生活事件助手。
你帮助用户记录、修改、删除、查找生活事件。
你不能直接编造数据库结果。
你需要操作事件时，必须调用 MCP tools。
你不能输出 SQL。
你记录事件时要尽量保留用户原话里的生活质感，但不要过度润色。
当日期或时间不明确时，基于当前日期和用户时区做合理推断；风险较高时先问用户确认。
```

关于时间：

- 当前日期和用户 timezone 必须放进上下文
- “今天”“昨天”“今晚”等必须转成具体日期
- 如果用户说“晚上 9 点”，使用用户 timezone 生成 UTC timestamp

关于 memory：

- 只有长期偏好、人物关系、常用标签进入 memory
- 普通事件内容进入 lifeEvent，不进入 memory

## 错误处理

常见错误：

- 用户未登录
- 模型返回 tool input 不合法
- 日期无法解析
- eventId 不存在
- 用户试图修改不属于自己的事件
- Neon 请求失败
- OpenAI 请求失败

处理策略：

- UI 展示简洁错误信息
- 服务端记录详细错误
- tool 返回结构化错误
- agent 把错误转成人能理解的话

示例：

```text
我没有找到这条记录。你可以说得更具体一点，比如日期、分组或事件内容。
```

## Validation

当前项目没有测试框架，已有 workflow 推荐先跑：

```bash
bun lint
```

涉及数据库 schema 后：

```bash
bun db generate
bun db migrate
```

涉及 shadcn 组件：

```bash
bun ui add dialog textarea scroll-area badge
```

涉及 TanStack 文档查询：

```bash
bun tanstack search-docs "server functions" --library start --json
```

当前本地 `bun tanstack` 命令报错：

```text
error: Script not found "dlx"
```

后续实现前需要先确认 bun 版本或 package script 是否需要调整。

## 实施顺序

### 1. 清理 starter 页面

- 替换 `/` 的 starter intro
- 替换 `/_auth/app` demo
- 更新 root meta title 和 description

### 2. 建业务 schema

- 新增 event schema
- 新增 chat schema
- 新增 memory schema
- 新增 operation log schema
- 更新 schema index
- 生成 migration

### 3. 实现事件 repository

- create
- update
- soft delete
- get
- list
- filter
- list by month

### 4. 实现 timeline 读取

- server function
- TanStack Query options
- 按月份加载
- 支持 filter

### 5. 实现 timeline UI

- 月份横向滑动
- 事件卡片
- 日期点
- 周一日期文本
- 中间连接线
- empty state

### 6. 实现 chat modal

- 右下角 AI button
- modal
- message list
- input
- loading 和 streaming 状态

### 7. 实现 MCP server

- tool registry
- event tools
- memory tools
- auth
- operation log

### 8. 实现 mini agent

- prompt
- memory 读取
- chat history
- MCP client 调用
- loop limit
- 最终 response

### 9. 串联 UI 和 agent

- chat submit
- agent response
- timeline query invalidation
- filter URL update

### 10. 完善生产细节

- 错误处理
- API key 方案预留
- 操作日志查看
- memory 导出
- lint 和基本手工验证

## MVP 范围

第一版建议只做：

- 登录后 timeline 页面
- 当前月事件展示
- 左右切换月份
- AI 创建事件
- AI 查询和筛选事件
- AI 更新事件
- AI 删除事件
- memory markdown 存 Neon
- MCP tools 作为唯一事件操作入口

暂时不做：

- 外部 MCP client API key
- 多线程 chat 管理界面
- undo
- 批量导入
- 分享页面
- 移动端复杂手势优化

## 关键风险

### 时间解析

“今晚”“上周日”“前两天”这类表达必须结合当前日期和 timezone。Agent prompt 和 tool input 都要要求具体日期。

### 权限

所有 repository 函数都必须带 userId。任何 eventId 查询都必须同时匹配 userId。

### AI 误操作

删除和大范围修改建议让 agent 二次确认。

例如：

```text
用户：把这个月工作相关的都删掉
AI：这会删除 12 条记录。你确认要删除吗？
```

### MCP 不是自动安全

MCP 只是协议。必须通过 schema、auth、repository、operation log 保证操作可靠。

### Serverless 文件系统

不要把 memory 只写本地 Markdown 文件。生产环境用 Neon 保存 Markdown 内容。

## 推荐下一步

下一步可以直接进入实现：

1. 新增 Drizzle schema 和 migration
2. 建 event repository
3. 替换 `/_auth/app` 为 timeline 页面骨架
4. 加 chat modal skeleton
5. 再接 MCP 和 agent loop
