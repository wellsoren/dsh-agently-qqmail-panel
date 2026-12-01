[English](README.en.md) | **简体中文**

# dsh-agently-qqmail-panel

当前版本 0.2.2；已在 Linux（DSH 0.2.2-rc.5）上验证。

面向 [DeepSeek Harness](https://github.com/deepseek-ai) 的 Agent Mail 面板：侧边栏中的自包含邮箱，能力由 [`@tencent-qqmail/agently-cli`](https://www.npmjs.com/package/@tencent-qqmail/agently-cli) 提供。

Host 端是唯一的信任边界 —— 鉴权、参数校验、清洗、确认令牌以及每一次落盘都发生在那里；浏览器端只负责渲染与收集表单输入。

## 功能

- 通过 Agently CLI 的 OAuth 设备流登录一次；面板从不保存或转发令牌。
- 浏览 `收件箱 / 已发送 / 回收站 / 垃圾邮件`，阅读邮件，支持三种搜索范围，筛选未读。
- 写信、回复、全部回复、转发、移入回收站、永久删除、清空回收站。
- 以文件上传方式添加附件；下载附件走一条经过校验的文件系统路径。
- 中英文词典；主题色继承宿主。
- 新邮件推送：Host 内常驻一条 `message +watch` 流，面板轮询本地缓冲，侧边栏图标显示未读点。这条通道只传 `{dir, message_id, occurred_at}`，从不传正文。
- 手机布局：面板宽度低于 768px 时，三栏变成三级页面 —— 带未读角标的文件夹、邮件列表、邮件详情，每级都有返回控件。
- 写信/回复是一张「邮件纸」：顶栏（取消、居中标题、发送）、逐行分隔的头部字段、占满剩余空间的无边框正文，以及底部工具条（附件、正文格式、模式开关）。

## 先审阅，后执行

所有带副作用的动作都是两阶段：

1. **预检。** Host 校验参数并计算摘要，返回 `202 {status:'pending', summary, confirmToken, expiresIn}` —— **不会执行任何可能改变结果的命令**。
2. **确认。** 同一请求带上令牌。Host 校验令牌（存在、未过期、未使用、摘要一致）并销毁它，然后执行。

摘要覆盖每一个可执行字段：收件人、抄送、密送、主题、正文 SHA-256、正文格式、附件哈希、`replyAll`、`includeAttachments`、`DELETE ALL` 短语以及清理截止时间。审阅卡展示了什么，执行的就是什么；任何差异都会得到 `409`，需要重新审阅。

令牌**不能**证明操作者是人 —— 以同一 uid 运行的 Agent 持有同样的凭据。它防的是误点与内容调包。

## 安全模型

| 方面 | 处理方式 |
|---|---|
| 调用方 | 路由挂在 `/api` 前缀下，先过宿主的 Host/Origin 围栏与鉴权。非属主对端得到 `403`，未鉴权客户端得到 `401`。 |
| 邮件 HTML | `sanitize-html` 白名单：`<script>`、`<style>`、`on*`、`style=`、`<base>`、`<meta http-equiv="refresh">`、`<svg>`、`<form>` 等一律丢弃；`<a>` 被重写为不可点击的 `<span>`。 |
| 渲染 | `iframe sandbox=""`（禁脚本、禁表单），`srcdoc` 首部带一条 CSP `meta`；远程图片永不加载，每个 `<img>` 变成携带原 `alt` 文本的占位块。 |
| 附件 | 每次下载落在一个全新的空子目录；返回任何字节前，Host 都会检查 `lstat`、`realpath` 与父目录。可疑产物会被改名移入 `quarantine/`，绝不在原地删除。 |
| 外发文本 | 所有错误与日志都经过 `redact()`：令牌、邮箱本地部分与家目录路径会被遮蔽。 |
| 配额 | 按路由分桶（读 60/分钟，写 20/分钟，上传 5/分钟且并发 2），超限直接返回 `429`，**不会启动 CLI**；所有真正调用 CLI 的请求还共用上游预算（默认 8/分钟、80/小时），排队而不是打爆账号配额。 |

## 环境要求

- DeepSeek Harness `0.2.2-rc.5`（`engines.dsh` 固定 `>=0.2.2-rc.5 <0.3.0`）。
- `@tencent-qqmail/agently-cli` `1.0.18` —— 默认随插件一起安装；全局安装同样可用，或用 `cliPath` 指向自备的那一份。

以 `link:` 方式本地安装不会解析包自身的依赖，所以要在插件目录先跑一次 `pnpm install`；否则内置 CLI 查找会失败，面板将回退到全局安装或报告缺失。

## 配置

所有键都是可选的；默认值如下。

| 配置项 | 默认值 | 含义 |
|---|---|---|
| `cliPath` | `""` | 为空时按「内置 → 全局」解析。 |
| `bundledCli` | `true` | 使用随插件安装的那一份 CLI。 |
| `runtimeDir` | `<dshHome>/agently-qqmail-panel` | 工作根目录；权限 `0700`，启动时以 `realpath` 冻结。 |
| `uploadsRoot` | `<runtimeDir>/uploads` | 暂存根目录；必须位于 `runtimeDir` 之下。 |
| `attachmentDir` | `<runtimeDir>/attachments` | 下载落点；同时也是下载命令的 `cwd`。 |
| `attachmentQuotaBytes` | `1073741824` | 附件总字节数，含隔离区。 |
| `uploadTtlMs` | `600000` | 暂存文件存活时间。 |
| `attachmentRetentionDays` | `7` | 下载文件保留天数。 |
| `confirmTtlMs` | `120000` | 写操作令牌存活时间。 |
| `authTtlMs` | `60000` | 登出与安装令牌存活时间。 |
| `maxUploadBytes` | `10485760` | 单文件上传上限，会被账号限制压低。 |
| `maxRequestBytes` | `2097152` | 非上传路由的业务请求体上限。 |
| `listPollMs` | `120000` | 列表刷新间隔。 |
| `listCacheMs` | `60000` | 单个文件夹页面的保温时长；新邮件会立即让所在文件夹失效。 |
| `prefetchFolders` | `false` | 后台预热其余三个文件夹；每次会多花 3 次 API 调用，默认关闭。 |
| `doctorCacheMs` | `30000` | `/doctor` 缓存；登录、登出与安装后失效。 |
| `countsCacheMs` | `600000` | 文件夹角标与侧边栏未读点的未读缓存。每个文件夹一次 `+list`；`?only=inbox` 只需一次。 |
| `unreadCounts` | `true` | 在手机文件夹页显示未读角标。 |
| `upstreamRequestsPerMinute` | `8` | 插件主动限制的上游请求数/分钟；账号真实上限 10，预留 watcher 与突发。 |
| `upstreamRequestsPerHour` | `80` | 插件主动限制的上游请求数/小时；账号真实上限 200，预留 watcher 的长轮询。 |
| `upstreamMaxWaitMs` | `15000` | 配额排队的最长等待；超过则返回 429 和准确的 `Retry-After`。 |
| `watch` | `true` | 插件激活期间保持新邮件流存活；长轮询会持续消耗配额，账号紧张时设为 `false`。 |
| `watchBufferSize` | `50` | 为稍后才打开的面板保留的事件数。 |
| `watchReconnectMax` | `6` | 监听器报告 `failed` 并停止前的重启次数。 |
| `unreadPollMs` | `60000` | 未读数轮询间隔。 |
| `unreadBadge` | `false` | 在侧边栏图标上显示未读点。 |
| `allowGlobalInstall` | `false` | 开启 `POST /install-cli-global`；否则 `403`。 |
| `allowSkillInstall` | `false` | 开启 `POST /install-skill`；否则 `403`。 |

## 已知限制

- 仅在 Linux 上验证过；Windows 与 macOS 未测试。
- 只有轮询，没有实时推送。
- watch 流会因休眠、断网或授权过期而中断。设置卡片会显示监听状态；重试到 `watchReconnectMax` 次后停止，而不是无限循环。触发限频（exit 7）时监听会直接停止，避免和面板争抢配额；配额恢复后重新加载插件即可重启监听。
- 未读点反映真实的收件箱未读数：页面加载时从 Host 取种子值，新邮件到达或读信时就地调整，写操作后与标签页重新获焦时再读一次。
- 自动响应 —— 自动回复、自动下载、关键词规则 —— 刻意不做：由邮件触发的动作会绕过审阅步骤，任何能给你发信的人都可能控制触发器。需要时请用 Agent 侧的 `agently-mail` skill，或定时任务。
- 未读角标跟随新邮件：每次新邮件事件 Host 都会丢弃未读缓存，所以重读总能拿到新数字；面板的数据超过十分钟后也会主动重读。
- 未读角标有上界：CLI 没有计数接口，每个文件夹按最多 50 封未读的一页来数，超出显示 `50+`；没有未读的文件夹不显示角标。四个箱的角标会按文件夹分别缓存，`?only=inbox` 预热的那一份会被完整角标请求复用。
- 不支持从回收站恢复（CLI 没有该子命令）。
- 正文支持纯文本与 Markdown；没有富文本编辑器。
- 草稿只存在组件状态里，切换面板即丢失。
- 营销邮件在 `<style>` 被丢弃后会失去视觉设计 —— 这是有意的取舍。

## 开发

```bash
pnpm install
```

自测套件 —— 覆盖摘要、退出码、清洗、文件名与路由的 76 项检查 —— 不在本仓库中，本地以 `node test/run.mjs` 运行。

已对照真实邮箱验证：`--version`/`auth status`/`+me`/`+list`/`+read` 的归一化，带附件的 `202 → 409（篡改）→ 200 → 409（重放）` 发送循环，`+trash` 后 `+delete`，以及运行中服务器上的三项鉴权断言（无 cookie 得 401、不可信 `Host` 得 403、伪造 `Origin` 得 403）。

Host 代码在激活时加载，所以改源码需要重启 `dsh web`；本 profile 使用 `link:`，因此下次启动就会拾取新文件。

## 许可证

MIT
