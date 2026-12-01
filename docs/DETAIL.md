# Agent Mail 面板

侧边栏里的自包含邮箱面板。宿主进程唯一持有可信边界：鉴权、校验、清洗、令牌与实际落盘全部发生在 Host 半边；浏览器半边只做展示与表单。

## 使用

1. 点击侧边栏「邮箱」图标。
2. 首次使用在环境自检卡上点「去登录」，按提示完成一次 OAuth device flow。
3. 之后即可浏览 `inbox / sent / trash / spam`、读信、搜索、写信、回复、转发、删除与清理附件。

登录凭据由 `agently-cli` 托管，插件不存储、不转发任何 token。

## 「先审阅、后执行」的两段式

所有会产生副作用或消耗配额的动作都是两段式：

1. **① 预览**：宿主只做本地参数校验与摘要计算，返回 `202 {status:'pending', summary, confirmToken, expiresIn}`，**不调用任何变更命令**。
2. **② 确认**：携带 `confirmToken` 再请求。宿主校验令牌（存在 / 未过期 / 未使用 / 摘要一致）后消费它，才真正执行。

摘要覆盖动作的全部可执行字段（收件人、抄送、密送、主题、正文 SHA-256、正文格式、附件哈希、`replyAll`、`includeAttachments`、`confirmString`、`cutoff` 等）。审阅卡上看到什么，执行的就是什么；任一字段不一致即 409，要求重新审阅。

令牌是**审阅与执行内容一致性**的保证，不是「人类在场证明」——同机同 uid 的 Agent 本来就持有同一份凭据。

## 安全边界

| 项 | 处理 |
|---|---|
| 调用者 | 路由注册在 `/api` 前缀 handler 内、宿主鉴权之后；非 owner 一律 403，无凭据 401 |
| 邮件正文 | `sanitize-html` 白名单清洗，`<style>`/`<script>`/`on*`/`style=` 全部剥离，`<a>` 改写为 `<span>` |
| 渲染 | `iframe sandbox`（无 `allow-scripts`、无 `allow-forms`）+ srcdoc 首部 CSP meta；远程图片永不加载 |
| 附件 | 每次下载落在新建的空子目录，复核 `lstat`/`realpath`/dirname 后才回传字节；异常产物 rename 进 `quarantine/` 隔离而非删除 |
| 出站文本 | 错误与日志统一经 `redact()`：掩码 token、邮箱本地部分与 home 路径 |
| 限额 | 插件侧按路由分桶限流（只读 60/min、写 20/min、上传 5/min），超限直接 429，不 spawn CLI |

## 窄屏（手机）布局

面板宽度小于 768px 时（`ResizeObserver` 量面板自身宽度，不看 UA，窄窗口的桌面端同样生效），三栏改为三级下钻：

```
文件夹（含每箱数量）  →  列表  →  正文
        ← 返回              ← 返回
```

三个界面**同时保持挂载**，用 `translateX` 平移切换；返回不清空列表、不重新请求、不丢滚动位置与分页游标。被挡住的层设 `inert` 与 `aria-hidden`，不进入 Tab 顺序与无障碍树。`Escape` 与返回按钮等价（写信 → 关闭，设置 → 关闭，正文 → 列表，列表 → 文件夹）。

正文页避免嵌套滚动：元信息与操作在顶部，附件/链接折叠进 `<details>`，**只有 iframe 自己滚动**，高度撑满剩余空间。输入框在窄屏为 16px（低于此 iOS Safari 聚焦会强制放大页面），触控目标不小于 38–44px，底部留 `env(safe-area-inset-bottom)`。

文件夹后只显示**未读**数量：`GET /counts` 每箱用 `+list --is-unread --limit 50` 数一页，超过 50 显示 `50+`，**没有未读就完全不显示**（一排 0 是噪音）。CLI 没有计数接口，所以这是四箱子集里最省又能说明问题的数字。每个文件夹单独缓存（`countsCacheMs`，默认 10 分钟），`?only=inbox` 预热的那一份会被完整角标请求复用；**写操作与每一条新邮件事件都会失效它**——否则新到的邮件会被 10 分钟缓存挡在外面，徽标停在旧数字上。失败结果不缓存：一次 429 不会让角标空白十分钟。客户端不再「取一次就锁死」，而是数据超过十分钟才重读；面板在线时收到事件还会先本地 +N 立即给出反馈。四个调用并发发出（实测冷启动约 2s，热路径 1ms）。`unreadCounts: false` 时该路由返回 `{disabled:true}` 且**不 spawn 任何进程**，文件夹页也就没有徽标。

## 文案与本地化

界面上不出现原始 OAuth scope 名。`+me` 的 `scopes` 在设置卡里映射成短语（`mail:read` → 读取邮件、`mail:send` → 发送邮件、`mail:delete` → 删除邮件、`alias:read` → 读取邮箱别名），未知 scope 只计数量、不展开；原始权限串收进「技术详情」折叠区，供排查用。配额同样改成整句（每分钟 / 每小时 / 每天发信），不再用 `/min · /h · /day` 这类缩写。

文件夹页标题用 `panel.brand`（QQ Agent Mail）；侧边栏图标标签仍用 `panel.title`（邮箱 / Mail），因为导航行宽度有限，且它与其它面板名并列时更短更好读。

## 新邮件推送（`+watch`）

Host 内常驻**一个** `message +watch --msg-format event` 进程（`watch: true`，默认开）。三条不可让步的约束：

1. **只用 `event` 模式。** 它输出 `{dir, message_id, occurred_at}`，没有任何邮件内容；正文永远只能经 `/message` 的清洗链路进入浏览器。实测事件格式就是这么一行 NDJSON。
2. **只用 `stdout: 'pipe'`。** 收集模式（collect）会为长驻进程持续写 spill 文件，永不回收；这里逐行解析原始流，并限制单行 64 KB。
3. **单例 + 可终止 + 有状态。** 不再需要"每个标签页一个监听"；插件卸载 `terminate()`；异常退出按 1s→2s→5s→15s→30s→60s 退避重启，连续 `watchReconnectMax` 次后置 `failed` 并停止——否则会得到"以为在监听、其实早已断开"的假象。退出码 3（授权失效）直接置 `unauthorized`，不重启；退出码 7（限频）直接置 `failed` 并提示 `rate limited; watcher stopped`，绝不继续尝试——watch 自身的长轮询也是 API 请求，继续重试只会让面板没有配额读信。

事件只进环形缓冲（`watchBufferSize`），`GET /events?since=<seq>` 本地返回增量：**不 spawn CLI、不耗 API 配额**，所以客户端可以每 3 秒轮询一次（`EVENT_POLL_MS`）。客户端侧：

- 收到收件箱事件 → 提示条「N 封新邮件」+ 文件夹徽标本地 +N（下次进入文件夹页时用 `/counts?refresh=1` 校正）+ 列表防抖刷新 1.5s；
- 侧边栏图标的未读点由**模块级共享 store**驱动，独立于面板是否挂载——否则面板没打开就永远不亮。它的语义是**真实未读数**，而非「离开后新到了几封」：页面加载时用 `GET /counts?only=inbox`（1 次调用）取权威值，收到事件本地 +N，打开一封未读邮件后 -1（`+read` 已在服务端置读，不额外请求），任何写操作后与标签页重新可见时各刷新一次。
- 未读点随真实未读数归零而消失，不靠「看过收件箱」清除；`?only=inbox` 只为单箱取数，避免为了一个点花四次调用。

自动化（自动回复/自动下载/关键词规则）**有意不做在插件里**：邮件内容一旦能触发写操作，就绕开了两段式审阅，且任何能给你发信的人都能控制触发器。这类流程交给 Agent：实时用 `+watch` 后台任务，非实时用定时任务。

## 延迟与缓存

实测拆分（本机、经代理）：CLI 进程启动约 **90 ms**，真正的 HTTPS 往返 **1.5–3 s**，抖动来自网络而非插件。因此每多一次 API 调用就是多两秒，优化只做两件事：**少调用**、**把调用挪出关键路径**。

| 手段 | 效果 |
|---|---|
| 列表页缓存 `listCacheMs`（默认 60s） | 回访同一文件夹 0 ms |
| 打开面板时才请求收件箱列表 | 页面加载省 1 次调用；首次打开面板 1.5–3 s，之后缓存 0 ms |
| 后台预取其余三箱（`prefetchFolders`，默认关，2 分钟节流） | 切箱 0–1 ms；代价是每次进邮箱后台 3 次调用，会吃掉账号 10 次/分钟配额的三成 |
| `/doctor` 两个本地探测并发 + 版本字符串缓存 | 247 ms → 一次探测的时间 |
| watcher 事件按目录失效缓存 | 新邮件不会被 60s 缓存挡在门外 |
| 骨架行 + 列表页内刷新只转小圈 | 冷路径（1.5–3s）不再像卡死 |

冷路径无法消除：一次列表就是一个来回。默认不预取，因为三个后台调用会吃掉账号 10 次/分钟配额的三成；需要即时感时可显式打开 `prefetchFolders`。所有真正走到 CLI 的调用还经过上游预算闸门（默认 8 次/分钟、80 次/小时，见 `lib/cli.js` 的 `ApiBudget`），配额不足时排队或返回准确的 `Retry-After`，不会把账号打到 429。

## 契约补充（实现时新增，均为增量字段）

- `GET /doctor` 额外返回 `ui:{unreadBadge,listPollMs,unreadPollMs}` 与 `features:{globalInstall,skillInstall}`：面板据此决定是否开启未读轮询、是否显示安装按钮。关闭的安装动作不会被渲染成按钮，避免点了才 403。
- `GET /message` 额外返回 `srcDoc`：已拼好 CSP meta 的完整文档，前端直接写进 `iframe.srcdoc`，避免在浏览器侧拼串。
- 上传接口返回 `201 {uploads:[{id,sha256,size,displayName}]}`。
- `attachments/cleanup` 的 ② 只接受 `{confirmToken}`：审阅时刻 `cutoff` 由宿主按令牌记录，最终删除集合始终按该 `cutoff` 重算，客户端无法影响。
- `GET /counts` 返回 `{folders:{inbox|sent|trash|spam:{unread,capped,error?}}, checkedAt}`；单箱失败只把该箱的 `unread` 置 `null`（该行不显示徽标），不拖垮整屏。
- `GET /doctor` 的 `features` 增加 `unreadCounts`；`doctor.watch` 返回 `{state, lastEventAt, restarts, error?}`。
- `GET /events?since=<n>` 返回 `{seq, events:[{seq,dir,id,at}], watch}`；`since` 非负整数，否则 400。

## 已知限制

- 仅在 Linux 上验证；Windows/macOS 未实机验证。
- 不做实时新邮件推送（只有轮询）。
- 不从回收站恢复（CLI 无对应子命令）。
- 正文只做纯文本 / Markdown，不做富文本编辑器。
- 草稿只存在组件状态里，切换面板即丢。
- 营销邮件的视觉还原会被有意降级（丢弃 `<style>` 是安全取舍）。
- **外发附件的文件名会按物理名规范化**（如 `附件测试.txt` → `____.txt`）。这是物理名/展示名分层设计的直接后果：`--attachment` 只能收相对路径，其 basename 即收件人看到的文件名。展示名只用于审阅卡、下载响应头与落盘文件。若将来要保留中文发出名，需要在 `uploads/` 下以展示名建文件，并重新评估 Windows 兼容性。

## 环境要求

- DeepSeek Harness `0.2.2-rc.5`（`engines.dsh` 限定 `>=0.2.2-rc.5 <0.3.0`）
- `@tencent-qqmail/agently-cli` `1.0.18`（默认随插件安装；也可用全局安装并配置 `cliPath`）

本地 `link:` 安装时 pnpm 不为其解析依赖，需先在插件目录执行 `pnpm install`，否则自带 CLI 解析失败、回落全局或进入缺失态。
