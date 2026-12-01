window.__ModuleLoader__.load({
  id: 'dsh-agently-qqmail-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'agently-qqmail-panel'
    const PANEL_ID = 'agently-qqmail-panel'
    const API = '/api/agently-qqmail-panel'

    // ------------------------------------------------------------- dictionaries
    const zh = {
      'panel.brand': 'QQ Agent 邮箱',
      'panel.title': 'QQ Agent 邮箱',
      'panel.settings': '设置',
      'panel.account': '账号信息',
      'panel.logout': '登出',
      'panel.unread': '未读',
      'panel.close': '关闭',
      'settings.quota': '配额',
      'settings.quotaValue': '每分钟 {minute} 次 · 每小时 {hour} 次 · 每天发信 {send} 封',
      'settings.permissions': '权限',
      'settings.perm.mail:read': '读取邮件',
      'settings.perm.mail:send': '发送邮件',
      'settings.perm.mail:delete': '删除邮件',
      'settings.perm.alias:read': '读取邮箱别名',
      'settings.perm.other': '{count} 项其他权限',
      'settings.listSeparator': '、',
      'settings.raw': '技术详情',
      'settings.rawScopes': '原始权限串',
      'env.skillPresent': '已安装 agently-mail skill',
      'folder.inbox': '收件箱',
      'folder.sent': '已发送',
      'folder.trash': '回收站',
      'folder.spam': '垃圾邮件',
      'folder.label': '邮箱文件夹',
      'folder.countAria': '{name}，{count} 封未读',
      'list.search': '搜索邮件',
      'list.searchPlaceholder': '搜索主题或正文…',
      'list.scope.all': '全部',
      'list.scope.subject': '主题',
      'list.scope.content': '正文',
      'list.unreadOnly': '仅未读',
      'list.clearFilter': '清除筛选',
      'list.loadMore': '加载更多',
      'list.refresh': '刷新',
      'list.from': '发件人',
      'list.to': '收件人',
      'list.noSubject': '（无主题）',
      'list.count': '{count} 封',
      'action.send': '写信',
      'action.reply': '回复',
      'action.replyAll': '全部回复',
      'action.forward': '转发',
      'action.trash': '移入回收站',
      'action.delete': '永久删除',
      'action.deleteAll': '清空回收站',
      'action.download': '下载',
      'action.openLink': '打开链接',
      'action.refresh': '刷新',
      'action.loadMore': '加载更多',
      'action.clearFilter': '清除筛选',
      'action.cleanup': '立即清理',
      'action.installSkill': '安装 skill',
      'action.installCli': '自动安装',
      'action.cancel': '取消',
      'action.confirm': '确认',
      'action.back': '返回',
      'action.close': '关闭',
      'action.retry': '重试',
      'action.addAttachment': '添加附件',
      'action.remove': '移除',
      'compose.title': '新邮件',
      'compose.replyTitle': '回复邮件',
      'compose.replyAllTitle': '回复全部',
      'compose.forwardTitle': '转发邮件',
      'compose.to': '收件人',
      'compose.cc': '抄送',
      'compose.bcc': '密送',
      'compose.from': '发件人',
      'compose.subject': '主题',
      'compose.body': '正文',
      'compose.format': '正文格式',
      'compose.format.plain': '纯文本',
      'compose.format.markdown': 'Markdown',
      'compose.format.html': 'HTML',
      'compose.replyAll': '回复全部收件人',
      'compose.includeAttachments': '包含原邮件附件',
      'compose.attachments': '附件',
      'compose.send': '发送',
      'compose.addressHint': '多个地址用逗号或分号分隔',
      'compose.addressInvalid': '地址格式不正确：{address}',
      'compose.bodyPlaceholder': '写点什么…',
      'compose.toRequired': '请填写收件人',
      'compose.subjectRequired': '请填写主题',
      'compose.bodyRequired': '请填写正文',
      'compose.subjectAuto': '自动沿用原主题',
      'compose.derivedHintTitle': '由原邮件决定，不可修改',
      'compose.accountUnknown': '当前登录账号',
      'compose.recipientUnknown': '（无收件人）',
      'compose.listSeparator': '、',
      'compose.sent': '邮件已发送',
      'state.empty.inbox': '收件箱是空的',
      'state.empty.search': '没有匹配的邮件',
      'state.empty.none': '这里没有邮件',
      'state.empty.reader': '选择一封邮件查看内容',
      'state.loading': '加载中…',
      'state.uploading': '上传中…',
      'state.uploadFailed': '附件上传失败',
      'state.imageBlocked': '图片已被拦截（不加载远程图片）',
      'state.attachments.cleaned': '已清理 {removed} 项，释放 {freed}',
      'state.newMail': '{count} 封新邮件',
      'settings.watch': '推送监听',
      'watch.state.running': '监听中',
      'watch.state.starting': '连接中',
      'watch.state.stopped': '已停止',
      'watch.state.unauthorized': '授权失效',
      'watch.state.unavailable': '未找到 CLI',
      'watch.state.failed': '已断开',
      'state.noAttachments': '没有附件',
      'state.links': '正文中的链接',
      'state.attachmentsTitle': '附件',
      'login.starting': '正在启动授权流程…',
      'login.awaitingUser': '请在浏览器中完成授权',
      'login.authorized': '授权已生效',
      'login.failed': '授权失败',
      'login.openHint': '如果没有自动打开浏览器，请手动访问下面的地址：',
      'login.retry': '重新授权',
      'confirm.title': '确认执行',
      'confirm.to': '收件人',
      'confirm.cc': '抄送',
      'confirm.bcc': '密送',
      'confirm.subject': '主题',
      'confirm.bodyPreview': '正文预览',
      'confirm.attachments': '附件',
      'confirm.confirmSend': '确认发送',
      'confirm.confirmDelete': '确认永久删除',
      'confirm.confirmDeleteAll': '清空回收站',
      'confirm.confirmTrash': '确认移入回收站',
      'confirm.replyAll': '回复全部收件人',
      'confirm.yes': '是',
      'confirm.no': '否',
      'confirm.confirmStringHint': '请输入 DELETE ALL 以继续',
      'confirm.confirmStringPlaceholder': 'DELETE ALL',
      'confirm.confirmLogout': '确认登出',
      'confirm.confirmInstall': '确认安装',
      'confirm.confirmCleanup': '确认清理',
      'confirm.targets': '将写入的目录',
      'confirm.skillAudit': '内容来自运行时 URL 且无完整性校验，安装后请人工过目 SKILL.md。',
      'confirm.expired': '审阅已过期，请重新审阅。',
      'confirm.cancel': '取消',
      'confirm.reReview': '重新审阅',
      'confirm.bodyLength': '正文 {length} 字节',
      'confirm.digestBound': '确认令牌绑定本次审阅的全部字段，任一处改动都会要求重新审阅。',
      'env.cliMissing.title': '找不到 agently-cli',
      'env.cliMissing.hint': '插件附带与全局安装都没有找到可运行的 CLI。可以先复制安装命令手动安装，或在设置里开启自动安装。',
      'env.cliMissing.copyCommand': '复制安装命令',
      'env.cliMissing.command': 'npm install -g @tencent-qqmail/agently-cli@1.0.18',
      'env.cliMissing.autoInstall': '自动安装（需开启 allowGlobalInstall）',
      'env.notLoggedIn.title': '还没有登录邮箱',
      'env.notLoggedIn.hint': '登录凭据由 agently-cli 托管，插件不接触任何 token。',
      'env.relogin': '去登录',
      'env.tokenInvalid.title': '登录已失效',
      'env.tokenInvalid.hint': '重新授权即可继续使用；CLI 会自动续期，不需要手动 refresh。',
      'env.credentialUnreadable.title': '当前环境无法访问凭据',
      'env.credentialUnreadable.hint': '这不是「未登录」，反复登录也不会成功。请按以下步骤排查。',
      'env.credentialUnreadable.steps': '1. 确认当前用户对本机凭据目录有读权限（Linux 无 keyring 时是加密文件）\n2. 确认没有其他进程占用或锁住凭据文件\n3. 在本机终端执行 agently-cli auth status 查看原始报错\n4. 修复后点重试',
      'env.skillMissing.hint': '只有 Agent 通路需要 skill，插件本身不依赖它。',
      'env.skillMissing.install': '安装 skill',
      'env.source.bundled': '插件自带',
      'env.source.global': '全局安装',
      'env.source.path': '自定义路径',
      'env.source.missing': '缺失',
      'update.available': 'agently-cli 有新版本 {version}',
      'update.howTo.registry': '在插件页点更新即可。',
      'update.howTo.link': '在插件目录执行 git pull && pnpm install 后重装 bundle。',
      'error.retry': '重试',
      'error.rateLimited': '请求过于频繁，请 {seconds} 秒后再试',
      'error.cancelled': '操作已取消',
      'error.unauthorized': '授权已失效，请重新登录',
      'error.bodyTooLarge': '正文过大，请在外部客户端查看',
      'error.uploadTooLarge': '文件超过大小上限',
      'error.attachmentUnsafe': '附件未通过安全检查，已隔离',
      'error.detail': '技术详情',
      'error.generic': '操作失败'
    }

    const en = {
      'panel.brand': 'QQ Agent Mail',
      'panel.title': 'QQ Agent Mail',
      'panel.settings': 'Settings',
      'panel.account': 'Account',
      'panel.logout': 'Sign out',
      'panel.unread': 'Unread',
      'panel.close': 'Close',
      'settings.quota': 'Quota',
      'settings.quotaValue': '{minute} per minute · {hour} per hour · {send} sends per day',
      'settings.permissions': 'Permissions',
      'settings.perm.mail:read': 'Read mail',
      'settings.perm.mail:send': 'Send mail',
      'settings.perm.mail:delete': 'Delete mail',
      'settings.perm.alias:read': 'Read mailbox aliases',
      'settings.perm.other': '{count} other permissions',
      'settings.listSeparator': ', ',
      'settings.raw': 'Technical details',
      'settings.rawScopes': 'Raw scope string',
      'env.skillPresent': 'agently-mail skill installed',
      'folder.inbox': 'Inbox',
      'folder.sent': 'Sent',
      'folder.trash': 'Trash',
      'folder.spam': 'Spam',
      'folder.label': 'Mail folders',
      'folder.countAria': '{name}: {count} unread',
      'list.search': 'Search mail',
      'list.searchPlaceholder': 'Search subject or body…',
      'list.scope.all': 'All',
      'list.scope.subject': 'Subject',
      'list.scope.content': 'Body',
      'list.unreadOnly': 'Unread only',
      'list.clearFilter': 'Clear filters',
      'list.loadMore': 'Load more',
      'list.refresh': 'Refresh',
      'list.from': 'From',
      'list.to': 'To',
      'list.noSubject': '(no subject)',
      'list.count': '{count} messages',
      'action.send': 'Write',
      'action.reply': 'Reply',
      'action.replyAll': 'Reply all',
      'action.forward': 'Forward',
      'action.trash': 'Move to trash',
      'action.delete': 'Delete permanently',
      'action.deleteAll': 'Empty trash',
      'action.download': 'Download',
      'action.openLink': 'Open link',
      'action.refresh': 'Refresh',
      'action.loadMore': 'Load more',
      'action.clearFilter': 'Clear filters',
      'action.cleanup': 'Clean up now',
      'action.installSkill': 'Install skill',
      'action.installCli': 'Install automatically',
      'action.cancel': 'Cancel',
      'action.confirm': 'Confirm',
      'action.back': 'Back',
      'action.close': 'Close',
      'action.retry': 'Retry',
      'action.addAttachment': 'Add attachment',
      'action.remove': 'Remove',
      'compose.title': 'New message',
      'compose.replyTitle': 'Reply',
      'compose.replyAllTitle': 'Reply all',
      'compose.forwardTitle': 'Forward',
      'compose.to': 'To',
      'compose.cc': 'Cc',
      'compose.bcc': 'Bcc',
      'compose.from': 'From',
      'compose.subject': 'Subject',
      'compose.body': 'Body',
      'compose.format': 'Body format',
      'compose.format.plain': 'Plain text',
      'compose.format.markdown': 'Markdown',
      'compose.format.html': 'HTML',
      'compose.replyAll': 'Reply to all recipients',
      'compose.includeAttachments': 'Include the original attachments',
      'compose.attachments': 'Attachments',
      'compose.send': 'Send',
      'compose.addressHint': 'Separate addresses with commas or semicolons',
      'compose.addressInvalid': 'Invalid address: {address}',
      'compose.bodyPlaceholder': 'Write a message…',
      'compose.toRequired': 'Add a recipient',
      'compose.subjectRequired': 'Add a subject',
      'compose.bodyRequired': 'Write the body first',
      'compose.subjectAuto': 'Kept from the original',
      'compose.derivedHintTitle': 'Decided by the original message',
      'compose.accountUnknown': 'Current account',
      'compose.recipientUnknown': '(no recipient)',
      'compose.listSeparator': ', ',
      'compose.sent': 'Message sent',
      'state.empty.inbox': 'Your inbox is empty',
      'state.empty.search': 'No message matches',
      'state.empty.none': 'Nothing here',
      'state.empty.reader': 'Select a message to read',
      'state.loading': 'Loading…',
      'state.uploading': 'Uploading…',
      'state.uploadFailed': 'The attachment could not be uploaded',
      'state.imageBlocked': 'Image blocked (remote images never load)',
      'state.attachments.cleaned': 'Cleaned {removed} items, freed {freed}',
      'state.newMail': '{count} new messages',
      'settings.watch': 'New-mail watch',
      'watch.state.running': 'Listening',
      'watch.state.starting': 'Connecting',
      'watch.state.stopped': 'Stopped',
      'watch.state.unauthorized': 'Authorization expired',
      'watch.state.unavailable': 'CLI not found',
      'watch.state.failed': 'Disconnected',
      'state.noAttachments': 'No attachments',
      'state.links': 'Links in the body',
      'state.attachmentsTitle': 'Attachments',
      'login.starting': 'Starting authorization…',
      'login.awaitingUser': 'Complete authorization in your browser',
      'login.authorized': 'Authorization is active',
      'login.failed': 'Authorization failed',
      'login.openHint': 'If your browser did not open automatically, open this address:',
      'login.retry': 'Authorize again',
      'confirm.title': 'Confirm this action',
      'confirm.to': 'To',
      'confirm.cc': 'Cc',
      'confirm.bcc': 'Bcc',
      'confirm.subject': 'Subject',
      'confirm.bodyPreview': 'Body preview',
      'confirm.attachments': 'Attachments',
      'confirm.confirmSend': 'Send',
      'confirm.confirmDelete': 'Delete permanently',
      'confirm.confirmDeleteAll': 'Empty the trash',
      'confirm.confirmTrash': 'Move to trash',
      'confirm.replyAll': 'Reply to all',
      'confirm.yes': 'Yes',
      'confirm.no': 'No',
      'confirm.confirmStringHint': 'Type DELETE ALL to continue',
      'confirm.confirmStringPlaceholder': 'DELETE ALL',
      'confirm.confirmLogout': 'Sign out',
      'confirm.confirmInstall': 'Install',
      'confirm.confirmCleanup': 'Clean up',
      'confirm.targets': 'Directories that will be written',
      'confirm.skillAudit': 'The content arrives from a runtime URL with no integrity check. Review SKILL.md afterwards.',
      'confirm.expired': 'This review expired. Review the action again.',
      'confirm.cancel': 'Cancel',
      'confirm.reReview': 'Review again',
      'confirm.bodyLength': 'Body is {length} bytes',
      'confirm.digestBound': 'The token is bound to every field above; changing any of them requires a new review.',
      'env.cliMissing.title': 'agently-cli was not found',
      'env.cliMissing.hint': 'Neither the bundled copy nor a global install resolved to a runnable CLI. Copy the install command, or enable automatic installation.',
      'env.cliMissing.copyCommand': 'Copy install command',
      'env.cliMissing.command': 'npm install -g @tencent-qqmail/agently-cli@1.0.18',
      'env.cliMissing.autoInstall': 'Install automatically (requires allowGlobalInstall)',
      'env.notLoggedIn.title': 'Not signed in',
      'env.notLoggedIn.hint': 'agently-cli holds the credentials; this panel never touches a token.',
      'env.relogin': 'Sign in',
      'env.tokenInvalid.title': 'Your sign-in expired',
      'env.tokenInvalid.hint': 'Authorize again to continue. The CLI renews automatically, so no manual refresh is needed.',
      'env.credentialUnreadable.title': 'Credentials are unreadable in this environment',
      'env.credentialUnreadable.hint': 'This is not "not signed in", and signing in again will not help. Check the following.',
      'env.credentialUnreadable.steps': '1. Confirm the current user can read the credential location (an encrypted file on Linux without a keyring)\n2. Confirm no other process holds or locks the credential file\n3. Run agently-cli auth status in a local terminal to see the raw error\n4. Press Retry once fixed',
      'env.skillMissing.hint': 'Only the Agent path needs the skill; this panel does not.',
      'env.skillMissing.install': 'Install skill',
      'env.source.bundled': 'Bundled',
      'env.source.global': 'Global install',
      'env.source.path': 'Configured path',
      'env.source.missing': 'Missing',
      'update.available': 'agently-cli {version} is available',
      'update.howTo.registry': 'Use Update on the plug-ins page.',
      'update.howTo.link': 'Run git pull && pnpm install in the plug-in directory, then reinstall the bundle.',
      'error.retry': 'Retry',
      'error.rateLimited': 'Too many requests; try again in {seconds}s',
      'error.cancelled': 'The operation was cancelled',
      'error.unauthorized': 'Your authorization expired; sign in again',
      'error.bodyTooLarge': 'The body is too large to render here',
      'error.uploadTooLarge': 'The file exceeds the size limit',
      'error.attachmentUnsafe': 'The attachment failed safety checks and was quarantined',
      'error.detail': 'Technical detail',
      'error.generic': 'The action failed'
    }

    // -------------------------------------------------------------------- css
    const CSS = `
.aqp-root{display:flex;height:100%;min-height:0;color:var(--dsw-alias-label-primary,inherit);font-size:14px}
.aqp-rail{display:flex;flex-direction:column;gap:2px;padding:8px;width:150px;flex:none;border-right:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24))}
.aqp-railBtn{display:flex;align-items:center;gap:8px;border:none;background:transparent;color:inherit;font:inherit;text-align:left;padding:7px 9px;border-radius:var(--dsw-radius-md,8px);cursor:pointer}
.aqp-railBtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-railBtn[aria-current="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16));font-weight:500}
.aqp-railBtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}
.aqp-railSpacer{flex:1}
.aqp-main{display:flex;flex:1;min-width:0;min-height:0}
.aqp-listPane{display:flex;flex-direction:column;width:340px;flex:none;min-height:0;border-right:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24))}
.aqp-toolbar{display:flex;align-items:center;gap:6px;padding:8px;flex-wrap:wrap}
.aqp-input,.aqp-select{font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.32));border-radius:var(--dsw-radius-sm,6px);padding:6px 8px;min-width:0}
.aqp-input:focus-visible,.aqp-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-1px}
.aqp-grow{flex:1;min-width:0}
.aqp-btn{display:inline-flex;align-items:center;gap:6px;font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.32));border-radius:var(--dsw-radius-sm,6px);padding:5px 10px;cursor:pointer;white-space:nowrap}
.aqp-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-btn:disabled{opacity:.5;cursor:default}
.aqp-btn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-1px}
.aqp-btnPrimary{border-color:transparent;background:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff}
.aqp-btnPrimary:hover:not(:disabled){filter:brightness(1.08);background:var(--dsw-alias-state-business-primary,#4d6bfe)}
.aqp-btnDanger{border-color:var(--dsw-alias-state-error-primary,#d33);color:var(--dsw-alias-state-error-primary,#d33)}
.aqp-scroll{overflow:auto;min-height:0;flex:1}
.aqp-item{display:block;width:100%;text-align:left;border:none;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));background:transparent;color:inherit;font:inherit;padding:9px 12px;cursor:pointer}
.aqp-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.aqp-item[aria-selected="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.18))}
.aqp-item:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}
.aqp-itemTop{display:flex;gap:8px;align-items:baseline}
.aqp-from{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1}
.aqp-time{font-size:12px;opacity:.6;flex:none}
.aqp-subject{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.aqp-snippet{font-size:12px;opacity:.66;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px}
.aqp-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#4d6bfe);flex:none}
.aqp-reader{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;padding:0}
.aqp-readerHead{padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2))}
.aqp-subjectBig{font-size:16px;font-weight:600;line-height:1.35;word-break:break-word}
.aqp-meta{font-size:12px;opacity:.7;margin-top:4px;word-break:break-word}
.aqp-frameWrap{padding:10px 14px;min-height:0;flex:1;overflow:auto}
.aqp-frame{width:100%;height:60vh;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:var(--dsw-radius-sm,6px);background:#fff;color-scheme:light}
.aqp-section{padding:8px 14px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));font-size:13px}
.aqp-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));border-radius:999px;padding:2px 9px;margin:2px 4px 2px 0;font-size:12px}
.aqp-skel{padding:11px 14px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.12))}
.aqp-skelLine{height:9px;border-radius:5px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.18));margin:5px 0}
.aqp-skelBody{height:180px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}
.aqp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:no-preference){.aqp-skelLine,.aqp-skelBody{animation:aqp-pulse 1.4s ease-in-out infinite}}
@keyframes aqp-pulse{0%,100%{opacity:.5}50%{opacity:1}}
.aqp-empty{display:flex;align-items:center;justify-content:center;height:100%;opacity:.6;padding:24px;text-align:center}
.aqp-overlay{position:absolute;inset:0;background:rgba(0,0,0,.32);display:flex;align-items:center;justify-content:center;padding:24px;z-index:20}
.aqp-dialog{background:var(--dsw-alias-bg-l1,#fff);color:var(--dsw-alias-label-primary,#111);border-radius:var(--dsw-radius-lg,12px);max-width:min(620px,92vw);max-height:86vh;display:flex;flex-direction:column;box-shadow:0 18px 48px rgba(0,0,0,.28);overflow:hidden}
.aqp-dialogHead{padding:14px 18px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24));font-weight:600}
.aqp-dialogBody{padding:14px 18px;overflow:auto;min-height:0}
.aqp-dialogFoot{display:flex;gap:8px;justify-content:flex-end;padding:12px 18px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24))}
.aqp-row{display:flex;gap:10px;padding:4px 0;font-size:13px;align-items:flex-start}
.aqp-rowKey{flex:none;width:78px;opacity:.66}
.aqp-rowValue{flex:1;min-width:0;word-break:break-word;white-space:pre-wrap}
.aqp-field{display:flex;gap:8px;align-items:center}
.aqp-field > label{flex:none;width:64px;opacity:.7;font-size:13px}
/* Compose sheet: a header bar, one row per header field, a body that takes the
   rest of the pane, and the write tools along the bottom edge. */
.aqp-compose{display:flex;flex-direction:column;flex:1;min-height:0;background:transparent;font-size:15px}
.aqp-composeHead{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr) minmax(0,1fr);align-items:center;gap:8px;min-height:52px;padding:0 6px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2))}
.aqp-composeCancel{justify-self:start;font:inherit;font-size:15px;color:var(--dsw-alias-state-business-primary,#4d6bfe);background:transparent;border:none;border-radius:var(--dsw-radius-sm,8px);padding:8px 10px;min-height:36px;cursor:pointer;white-space:nowrap}
.aqp-composeCancel:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-composeTitle{justify-self:center;min-width:0;max-width:100%;margin:0;font-size:15px;font-weight:600;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aqp-composeSend{justify-self:end;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:15px;font-weight:600;color:var(--dsw-alias-state-business-primary,#4d6bfe);background:transparent;border:none;border-radius:var(--dsw-radius-sm,8px);padding:8px 10px;min-height:36px;cursor:pointer;white-space:nowrap}
.aqp-composeSend:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-composeSend:disabled{opacity:.45;cursor:default}
.aqp-composeCancel:focus-visible,.aqp-composeSend:focus-visible,.aqp-composeMini:focus-visible,.aqp-composeTool:focus-visible,.aqp-composeSelect:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}
.aqp-composeFields{flex:none;display:flex;flex-direction:column}
.aqp-composeRow{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 16px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16))}
.aqp-composeRow:focus-within{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.aqp-composeLabel{flex:none;width:52px;font-size:13px;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.9))}
.aqp-composeValue{flex:1;min-width:0;font-size:15px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aqp-composeWrap{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
.aqp-composeMuted{color:var(--dsw-alias-label-secondary,rgba(127,127,127,.9))}
.aqp-composeInput{flex:1;min-width:0;width:100%;font:inherit;font-size:15px;line-height:1.45;color:inherit;background:transparent;border:none;outline:none;padding:0}
.aqp-composeInput::placeholder,.aqp-composeTextarea::placeholder{color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.72))}
.aqp-composeRowTools{flex:none;display:flex;align-items:center;gap:2px}
.aqp-composeMini{font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.9));background:transparent;border:none;border-radius:var(--dsw-radius-sm,8px);padding:4px 6px;cursor:pointer;white-space:nowrap}
.aqp-composeMini:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}
.aqp-composeHint{flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.72));white-space:nowrap}
.aqp-composeBody{flex:1;min-height:0;display:flex;padding:10px 16px 12px}
.aqp-composeTextarea{flex:1;min-height:0;width:100%;font:inherit;font-size:15px;line-height:1.7;color:inherit;background:transparent;border:none;outline:none;resize:none;padding:0}
.aqp-composeUploads{flex:none;display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 8px}
.aqp-composeChipX{font:inherit;font-size:13px;line-height:1;background:transparent;border:none;color:inherit;opacity:.6;cursor:pointer;padding:0 2px}
.aqp-composeChipX:hover{opacity:1}
.aqp-composeError{flex:none;margin:0 16px 8px;font-size:12.5px;color:var(--dsw-alias-state-error-primary,#d33)}
.aqp-composeFoot{flex:none;display:flex;align-items:center;gap:6px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));flex-wrap:wrap}
.aqp-composeTool{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.9));background:transparent;border:none;border-radius:var(--dsw-radius-sm,8px);padding:6px 8px;min-height:34px;cursor:pointer}
.aqp-composeTool:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}
.aqp-composeTool:disabled{opacity:.5;cursor:default}
.aqp-composeSelect{appearance:none;-webkit-appearance:none;font:inherit;font-size:13px;color:inherit;background:transparent;border:none;border-radius:var(--dsw-radius-sm,8px);padding:4px 2px;cursor:pointer}
.aqp-composeSpacer{flex:1;min-width:0}
.aqp-composeChevron{font-size:10px;line-height:1;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.72));margin-left:-4px}
.aqp-composeToggle{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.9));white-space:nowrap;min-height:34px;cursor:pointer}
.aqp-composeToggle input{accent-color:var(--dsw-alias-state-business-primary,#4d6bfe)}
.aqp-notice{font-size:12px;padding:6px 10px;border-radius:var(--dsw-radius-sm,6px);background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-error{color:var(--dsw-alias-state-error-primary,#d33)}
.aqp-gate{display:flex;align-items:center;justify-content:center;height:100%;padding:24px}
.aqp-card{max-width:520px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:var(--dsw-radius-lg,12px);padding:18px}
.aqp-cardTitle{font-weight:600;font-size:15px;margin:0 0 8px}
.aqp-muted{opacity:.72;font-size:13px;line-height:1.55}
.aqp-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));padding:6px 8px;border-radius:6px;word-break:break-all}
.aqp-stack{display:flex;flex-direction:column;gap:10px}
.aqp-inline{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.aqp-popover{position:absolute;left:8px;bottom:8px;width:250px;background:var(--dsw-alias-bg-l1,#fff);color:var(--dsw-alias-label-primary,#111);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));border-radius:var(--dsw-radius-md,8px);box-shadow:0 10px 30px rgba(0,0,0,.2);padding:10px;z-index:15;font-size:13px}
.aqp-spin{display:inline-block;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:aqp-spin .7s linear infinite}
@keyframes aqp-spin{to{transform:rotate(360deg)}}
/* Narrow (phone) layout: three stacked layers instead of three columns. */
.aqp-root[data-narrow="true"]{flex-direction:column;padding-bottom:env(safe-area-inset-bottom,0)}
.aqp-narrowTrack{position:relative;flex:1;min-height:0;overflow:hidden}
.aqp-layer{position:absolute;inset:0;display:flex;flex-direction:column;min-height:0;background:var(--dsw-alias-bg-l1,Canvas);transition:transform .22s var(--ds-ease-in-out,ease)}
.aqp-layer[data-active="false"]{pointer-events:none}
.aqp-layerHead{display:flex;align-items:center;gap:6px;padding:4px 8px;min-height:48px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24))}
.aqp-layerTitle{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aqp-backBtn{flex:none;min-width:44px;min-height:44px;font-size:22px;line-height:1;border:none;background:transparent;color:inherit;border-radius:var(--dsw-radius-md,8px);cursor:pointer}
.aqp-backBtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12))}
.aqp-backBtn:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}
.aqp-folderScreen{display:flex;flex-direction:column;flex:1;min-height:0}
.aqp-folderRow{display:flex;align-items:center;gap:10px;width:100%;min-height:56px;padding:0 16px;border:none;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16));background:transparent;color:inherit;font:inherit;font-size:15px;text-align:left;cursor:pointer}
.aqp-folderRow:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.aqp-folderRow:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:-2px}
.aqp-count{flex:none;opacity:.62;font-size:13px;font-variant-numeric:tabular-nums}
.aqp-iconDot{position:absolute;top:-1px;right:-1px;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#4d6bfe);box-shadow:0 0 0 2px var(--dsw-specific-sidebar-fill,transparent)}
.aqp-unread{flex:none;min-width:20px;text-align:right;font-size:13px;font-weight:600;color:var(--dsw-alias-state-business-primary,#4d6bfe);font-variant-numeric:tabular-nums}
.aqp-chevron{flex:none;opacity:.4;font-size:18px}
.aqp-readerColumn{display:flex;flex-direction:column;flex:1;min-height:0}
.aqp-readerMeta{padding:10px 14px 0;flex:none}
.aqp-extras{flex:none;margin:6px 14px 0;font-size:13px}
.aqp-extras>summary{cursor:pointer;min-height:36px;padding:7px 0;list-style:revert}
.aqp-frameFillWrap{display:flex;flex:1;min-height:0;padding:10px 12px 12px}
.aqp-frameFill{flex:1;min-height:0;height:auto}
.aqp-narrow .aqp-input,.aqp-narrow .aqp-select,.aqp-narrow .aqp-composeInput,.aqp-narrow .aqp-composeSelect,.aqp-narrow .aqp-composeTextarea{font-size:16px}
.aqp-narrow .aqp-composeRow{min-height:52px}
.aqp-narrow .aqp-composeCancel,.aqp-narrow .aqp-composeSend{min-height:40px}
.aqp-narrow .aqp-composeTool,.aqp-narrow .aqp-composeToggle{min-height:40px}
.aqp-narrow .aqp-composeMini{display:inline-flex;align-items:center;min-height:36px;padding:6px 8px;font-size:14px}
.aqp-narrow .aqp-btn{min-height:38px;padding:7px 11px}
.aqp-narrow .aqp-item{padding:12px 14px}
.aqp-narrow .aqp-toolbar{padding:6px 8px;gap:6px}
.aqp-narrow .aqp-popover{left:8px;right:8px;width:auto;max-height:70%;overflow:auto}
@media (prefers-reduced-motion:reduce){.aqp-spin{animation-duration:2s}.aqp-layer{transition:none}}
`


    // ----------------------------------------------------------------- helpers
    const EMAIL = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]{2,}$/

    function splitAddresses(text) {
      return String(text ?? '')
        .split(/[,;\n]+/)
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0)
    }

    function firstInvalid(addresses) {
      for (const address of addresses) if (!EMAIL.test(address)) return address
      return undefined
    }

    function formatTime(value) {
      if (typeof value !== 'string' || value.length === 0) return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      const now = Date.now()
      const delta = now - date.getTime()
      if (delta >= 0 && delta < 86_400_000) {
        return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      }
      if (delta >= 86_400_000 && delta < 6 * 86_400_000) {
        return date.toLocaleDateString(undefined, { weekday: 'short' })
      }
      return date.toLocaleDateString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' })
    }

    function formatBytes(bytes) {
      const value = Number(bytes)
      if (!Number.isFinite(value) || value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let index = 0
      let size = value
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024
        index += 1
      }
      return `${size >= 10 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`
    }

    function messageOf(error, t) {
      if (error === undefined || error === null) return t('error.generic')
      const status = Number(error.status ?? 0)
      if (status === 401) return t('error.unauthorized')
      if (status === 429) return t('error.rateLimited', { seconds: String(error.retryAfter ?? 5) })
      if (status === 413) return t('error.bodyTooLarge')
      if (error.code === 'upload_too_large') return t('error.uploadTooLarge')
      if (error.code === 'download_escape' || error.code === 'download_shape') return t('error.attachmentUnsafe')
      if (error.code === 'confirm_expired' || error.code === 'confirm_unknown' || error.code === 'confirm_mismatch') {
        return t('confirm.expired')
      }
      if (error.code === 'rate_limited') return t('error.rateLimited', { seconds: String(error.retryAfter ?? 5) })
      const text = typeof error.message === 'string' ? error.message : ''
      return text.length > 0 ? text : t('error.generic')
    }

    async function apiRequest(path, options = {}) {
      const init = { method: options.method ?? 'GET', credentials: 'same-origin' }
      if (options.signal !== undefined) init.signal = options.signal
      if (options.json !== undefined) {
        init.headers = { 'content-type': 'application/json' }
        init.body = JSON.stringify(options.json)
      }
      const response = await fetch(`${API}${path}`, init)
      const text = await response.text()
      let payload = {}
      if (text.length > 0) {
        try {
          payload = JSON.parse(text)
        } catch {
          payload = {}
        }
      }
      if (!response.ok) {
        const error = new Error(payload?.error?.message ?? `request failed with ${response.status}`)
        error.status = response.status
        error.code = payload?.error?.code
        error.detail = payload?.error?.detail
        const retryAfter = Number(response.headers.get('retry-after') ?? 0)
        if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfter = retryAfter
        throw error
      }
      return payload
    }

    // -------------------------------------------------------- new-mail signals
    // Shared between the sidebar icon and the panel: the icon must show an
    // unread dot even when the panel has never been opened.
    function createMailSignals() {
      let snapshot = { unreadInbox: null, watchState: undefined, version: 0, batch: [] }
      const listeners = new Set()
      const emit = () => {
        for (const listener of listeners) listener(snapshot)
      }
      return {
        get: () => snapshot,
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        setWatchState(state) {
          if (snapshot.watchState === state) return
          snapshot = { ...snapshot, watchState: state }
          emit()
        },
        /** Authoritative value from the Host. */
        setUnread(value) {
          if (!Number.isFinite(value) || value < 0) return
          const unreadInbox = Math.floor(value)
          if (snapshot.unreadInbox === unreadInbox) return
          snapshot = { ...snapshot, unreadInbox }
          emit()
        },
        /** Optimistic adjust for arrivals and for messages just read. */
        bumpUnread(delta) {
          if (!Number.isFinite(delta) || delta === 0) return
          const base = snapshot.unreadInbox ?? 0
          const unreadInbox = Math.max(0, base + delta)
          if (snapshot.unreadInbox === unreadInbox) return
          snapshot = { ...snapshot, unreadInbox }
          emit()
        },
        push(events) {
          if (!Array.isArray(events) || events.length === 0) return
          const base = snapshot.unreadInbox ?? 0
          snapshot = {
            ...snapshot,
            unreadInbox: base + events.length,
            version: snapshot.version + 1,
            batch: events,
          }
          emit()
        },
      }
    }

    const mailSignals = createMailSignals()

    /** Last time the authoritative inbox count was read, to keep tab focus cheap. */
    let unreadFetchedAt = 0
    /**
     * Re-read the authoritative inbox unread count for the sidebar dot.
     * Every visibility change used to spend a request; a minute of throttling
     * keeps a tab-switching user from eating the ten-per-minute account budget.
     */
    async function refreshUnreadSignal(force = false) {
      const now = Date.now()
      if (!force && now - unreadFetchedAt < 60_000) return
      unreadFetchedAt = now
      try {
        const payload = await apiRequest('/counts?only=inbox')
        const unread = payload?.folders?.inbox?.unread
        if (typeof unread === 'number') mailSignals.setUnread(unread)
      } catch {
        // A Host without the route, or a transient failure: keep the old value.
      }
    }
    /** Fixed cadence for the local event poll; it never spawns a CLI process. */
    const EVENT_POLL_MS = 3000
    /**
     * Browsing folders is one network round trip each (~1.5-3s). Warming the
     * other three pages in the background makes every switch instant; the Host
     * caches a page for a minute, so the cost is bounded and mostly free.
     */
    const PREFETCH_GAP_MS = 120_000
    let prefetchedAt = 0

    async function prefetchOtherFolders(exclude) {
      if (Date.now() - prefetchedAt < PREFETCH_GAP_MS) return
      prefetchedAt = Date.now()
      for (const dir of ['inbox', 'sent', 'trash', 'spam']) {
        if (dir === exclude) continue
        try {
          await apiRequest(`/list?dir=${dir}&limit=20`)
        } catch {
          // Prewarming is best-effort: a failure costs nothing visible.
        }
      }
    }
    /** Set once in apply so the icon can localize without slot props. */
    let panelText = (key) => key

    function useMailSignals() {
      const [snapshot, setSnapshot] = useState(() => mailSignals.get())
      useEffect(() => mailSignals.subscribe(setSnapshot), [])
      return snapshot
    }

    // ------------------------------------------------------------- components
    function Spinner() {
      return h('span', { className: 'aqp-spin', 'aria-hidden': 'true' })
    }

    /** Placeholder rows: a blank pane for two seconds reads as "stuck". */
    function ListSkeleton({ rows = 6 }) {
      return h(
        'div',
        { className: 'aqp-scroll' },
        h('p', { className: 'aqp-sr', role: 'status' }, '…'),
        Array.from({ length: rows }, (_, index) =>
          h(
            'div',
            { key: index, className: 'aqp-skel', 'aria-hidden': 'true' },
            h('div', { className: 'aqp-skelLine', style: { width: '42%' } }),
            h('div', { className: 'aqp-skelLine', style: { width: '78%' } }),
          ),
        ),
      )
    }

    /** The list already knows the subject and sender, so show them at once. */
    function ReaderSkeleton({ t, item }) {
      return h(
        'div',
        { className: 'aqp-reader' },
        h(
          'div',
          { className: 'aqp-readerHead' },
          h('div', { className: 'aqp-subjectBig' }, item?.subject || t('state.loading')),
          h(
            'div',
            { className: 'aqp-meta' },
            item === undefined ? '' : `${item.from?.name || item.from?.email || ''} · ${formatTime(item.createdAt)}`,
          ),
          h('div', { className: 'aqp-inline', style: { marginTop: 8 } }, h(Spinner), h('span', { className: 'aqp-muted' }, t('state.loading'))),
        ),
        h('div', { className: 'aqp-frameWrap' }, h('div', { className: 'aqp-skelBody', 'aria-hidden': 'true' })),
      )
    }

    function MailIcon({ size = 18, active }) {
      const signals = useMailSignals()
      const unread = typeof signals.unreadInbox === 'number' && signals.unreadInbox > 0
      return h(
        'span',
        { style: { position: 'relative', display: 'inline-flex' } },
        h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block' },
        },
        h('rect', { x: 2.75, y: 4.75, width: 18.5, height: 14.5, rx: 2.75 }),
        h('path', { d: 'M3.2 6.4 11.06 12.1a1.6 1.6 0 0 0 1.88 0L20.8 6.4' }),
        active ? h('path', { d: 'M7.1 17.6h6.4' }) : null,
        ),
        unread ? h('span', { className: 'aqp-iconDot', role: 'img', 'aria-label': panelText('panel.unread') }) : null,
      )
    }

    function ToolbarButton({ onClick, children, disabled, title, tone }) {
      const className = tone === 'danger' ? 'aqp-btn aqp-btnDanger' : 'aqp-btn'
      return h('button', { type: 'button', className, onClick, disabled, title: title ?? undefined }, children)
    }

    function EnvGate({ state, doctor, t, onRetry, onStartLogin, login, onCopyCommand, onInstallCli, allowGlobalInstall }) {
      const title = {
        cliMissing: t('env.cliMissing.title'),
        notLoggedIn: t('env.notLoggedIn.title'),
        tokenInvalid: t('env.tokenInvalid.title'),
        credentialUnreadable: t('env.credentialUnreadable.title'),
        error: t('env.credentialUnreadable.title'),
      }[state]

      const body = []

      if (state === 'cliMissing') {
        body.push(h('p', { key: 'h', className: 'aqp-muted' }, t('env.cliMissing.hint')))
        body.push(h('div', { key: 'cmd', className: 'aqp-code' }, t('env.cliMissing.command')))
        body.push(
          h(
            'div',
            { key: 'row', className: 'aqp-inline' },
            h(ToolbarButton, { key: 'copy', onClick: onCopyCommand }, t('env.cliMissing.copyCommand')),
            allowGlobalInstall
              ? h(ToolbarButton, { key: 'inst', onClick: onInstallCli }, t('env.cliMissing.autoInstall'))
              : null,
            h(ToolbarButton, { key: 'retry', onClick: onRetry }, t('error.retry')),
          ),
        )
      } else if (state === 'credentialUnreadable' || state === 'error') {
        body.push(h('p', { key: 'h', className: 'aqp-muted' }, t('env.credentialUnreadable.hint')))
        body.push(h('pre', { key: 'steps', className: 'aqp-muted', style: { whiteSpace: 'pre-wrap', margin: 0 } }, t('env.credentialUnreadable.steps')))
        body.push(h('div', { key: 'row', className: 'aqp-inline' }, h(ToolbarButton, { key: 'retry', onClick: onRetry }, t('error.retry'))))
      } else {
        body.push(h('p', { key: 'h', className: 'aqp-muted' }, state === 'tokenInvalid' ? t('env.tokenInvalid.hint') : t('env.notLoggedIn.hint')))
        body.push(
          h(
            'div',
            { key: 'row', className: 'aqp-inline' },
            h(
              ToolbarButton,
              { key: 'login', onClick: onStartLogin },
              login?.phase === 'starting' || login?.phase === 'awaiting_user' ? h(Spinner, { key: 's' }) : null,
              state === 'tokenInvalid' ? t('login.retry') : t('env.relogin'),
            ),
            h(ToolbarButton, { key: 'retry', onClick: onRetry }, t('error.retry')),
          ),
        )
        if (login !== undefined && login !== null) {
          body.push(
            h(
              'p',
              { key: 'phase', className: 'aqp-muted', role: 'status' },
              login.phase === 'starting'
                ? t('login.starting')
                : login.phase === 'awaiting_user'
                  ? t('login.awaitingUser')
                  : login.phase === 'authorized'
                    ? t('login.authorized')
                    : t('login.failed'),
            ),
          )
          if (login.phase === 'awaiting_user' && typeof login.url === 'string') {
            body.push(h('p', { key: 'hint', className: 'aqp-muted' }, t('login.openHint')))
            body.push(
              h(
                'a',
                { key: 'url', className: 'aqp-code', href: login.url, target: '_blank', rel: 'noopener noreferrer' },
                login.url,
              ),
            )
          }
          if (login.phase === 'failed' && typeof login.error === 'string') {
            body.push(h('p', { key: 'err', className: 'aqp-muted aqp-error' }, login.error))
          }
        }
      }

      const footer = doctor !== undefined && doctor !== null
        ? h(
            'p',
            { className: 'aqp-muted', style: { marginTop: 12, marginBottom: 0, fontSize: 12 } },
            `${t(`env.source.${doctor.cli?.source ?? 'missing'}`)} · ${doctor.platform ?? ''} ${doctor.arch ?? ''}`,
          )
        : null

      return h(
        'div',
        { className: 'aqp-gate' },
        h(
          'div',
          { className: 'aqp-card', role: 'alertdialog', 'aria-label': title },
          h('h2', { className: 'aqp-cardTitle' }, title),
          h('div', { className: 'aqp-stack' }, body),
          footer,
        ),
      )
    }

    function FolderRail({ folder, onSelect, t, onOpenSettings, extra }) {
      const folders = ['inbox', 'sent', 'trash', 'spam']
      return h(
        'nav',
        { className: 'aqp-rail', 'aria-label': t('folder.label') },
        folders.map((name) =>
          h(
            'button',
            {
              key: name,
              type: 'button',
              className: 'aqp-railBtn',
              'aria-current': folder === name ? 'true' : undefined,
              onClick: () => onSelect(name),
            },
            t(`folder.${name}`),
          ),
        ),
        extra ?? null,
        h('div', { className: 'aqp-railSpacer' }),
        h(
          'button',
          { type: 'button', className: 'aqp-railBtn', 'aria-haspopup': 'dialog', onClick: onOpenSettings },
          t('panel.settings'),
        ),
      )
    }

    /** The permissions worth naming, in the order a reader expects them. */
    const SCOPE_ORDER = ['mail:read', 'mail:send', 'mail:delete', 'alias:read']

    function SettingsPopover({ t, account, skill, watchState, onClose, onLogout, onCleanup, onInstallSkill, allowSkillInstall, cleanupResult }) {
      const ref = useRef(null)
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
      }, [onClose])
      const rows = []
      const scopes = Array.isArray(account?.scopes) ? account.scopes : []
      if (account !== null && account !== undefined) {
        rows.push(h('div', { key: 'email', className: 'aqp-row' }, h('span', { className: 'aqp-rowKey' }, t('panel.account')), h('span', { className: 'aqp-rowValue' }, account.email ?? '—')))
        const limits = account.rateLimits ?? {}
        rows.push(
          h(
            'div',
            { key: 'limits', className: 'aqp-row' },
            h('span', { className: 'aqp-rowKey' }, t('settings.quota')),
            h(
              'span',
              { className: 'aqp-rowValue' },
              t('settings.quotaValue', {
                minute: String(limits.requests_per_minute ?? '—'),
                hour: String(limits.requests_per_hour ?? '—'),
                send: String(limits.daily_send_quota ?? '—'),
              }),
            ),
          ),
        )
        // Raw OAuth scope names mean nothing to a reader, so show what the
        // credential may do in plain words and keep the raw string for support.
        if (scopes.length > 0) {
          const rank = (scope) => {
            const index = SCOPE_ORDER.indexOf(scope)
            return index < 0 ? SCOPE_ORDER.length : index
          }
          const ordered = [...scopes].sort((left, right) => rank(left) - rank(right))
          const known = []
          let unknown = 0
          for (const scope of ordered) {
            if (SCOPE_ORDER.includes(scope)) known.push(t(`settings.perm.${scope}`))
            else unknown += 1
          }
          if (unknown > 0) known.push(t('settings.perm.other', { count: String(unknown) }))
          rows.push(
            h(
              'div',
              { key: 'scopes', className: 'aqp-row' },
              h('span', { className: 'aqp-rowKey' }, t('settings.permissions')),
              h('span', { className: 'aqp-rowValue' }, known.join(t('settings.listSeparator'))),
            ),
          )
        }
      }
      if (watchState !== undefined) {
        rows.push(
          h(
            'div',
            { key: 'watch', className: 'aqp-row' },
            h('span', { className: 'aqp-rowKey' }, t('settings.watch')),
            h('span', { className: 'aqp-rowValue', role: 'status' }, t(`watch.state.${watchState}`)),
          ),
        )
      }
      const skillLine = h(
        'p',
        { key: 'skill', className: 'aqp-muted', style: { margin: '6px 0' } },
        skill?.present === true ? t('env.skillPresent') : t('env.skillMissing.hint'),
      )
      return h(
        'div',
        { className: 'aqp-popover', role: 'dialog', 'aria-label': t('panel.settings'), ref },
        h('div', { className: 'aqp-stack' }, rows),
        scopes.length > 0
          ? h(
              'details',
              { key: 'raw', className: 'aqp-extras' },
              h('summary', null, t('settings.raw')),
              h('div', { className: 'aqp-code', style: { marginTop: 6 } }, `${t('settings.rawScopes')}: ${scopes.join(' ')}`),
            )
          : null,
        skillLine,
        allowSkillInstall && skill?.present !== true
          ? h(ToolbarButton, { key: 'installSkill', onClick: onInstallSkill }, t('env.skillMissing.install'))
          : null,
        h('div', { className: 'aqp-inline', style: { marginTop: 8 } },
          h(ToolbarButton, { key: 'cleanup', onClick: onCleanup }, t('action.cleanup')),
          h(ToolbarButton, { key: 'logout', onClick: onLogout, tone: 'danger' }, t('panel.logout')),
          h(ToolbarButton, { key: 'close', onClick: onClose }, t('action.close')),
        ),
        cleanupResult !== undefined && cleanupResult !== null
          ? h('p', { key: 'cleanupResult', className: 'aqp-muted', role: 'status' }, t('state.attachments.cleaned', { removed: String(cleanupResult.removed ?? 0), freed: formatBytes(cleanupResult.freed ?? 0) }))
          : null,
      )
    }

    function MessageList({ t, items, selectedId, onSelect, onLoadMore, hasMore, loading, emptyKey }) {
      if (loading && items.length === 0) return h(ListSkeleton, {})
      if (items.length === 0) {
        return h('div', { className: 'aqp-empty', role: 'status' }, t(emptyKey))
      }
      return h(
        'div',
        { className: 'aqp-scroll', role: 'listbox', 'aria-label': t('folder.label'), tabIndex: -1 },
        items.map((item) =>
          h(
            'button',
            {
              key: item.id,
              type: 'button',
              role: 'option',
              'aria-selected': selectedId === item.id ? 'true' : 'false',
              className: 'aqp-item',
              onClick: () => onSelect(item.id),
            },
            h(
              'div',
              { className: 'aqp-itemTop' },
              !item.isRead ? h('span', { className: 'aqp-dot', 'aria-label': t('panel.unread') }) : null,
              h('span', { className: 'aqp-from' }, item.from?.name || item.from?.email || '—'),
              h('span', { className: 'aqp-time' }, formatTime(item.createdAt)),
            ),
            h('div', { className: 'aqp-subject' }, item.subject || t('list.noSubject')),
            item.snippet ? h('div', { className: 'aqp-snippet' }, item.snippet) : null,
          ),
        ),
        hasMore
          ? h(
              'div',
              { key: 'more', style: { padding: '10px', textAlign: 'center' } },
              h(ToolbarButton, { onClick: onLoadMore, disabled: loading }, loading ? h(Spinner) : null, t('action.loadMore')),
            )
          : null,
      )
    }

    function Reader({ t, data, onReply, onReplyAll, onForward, onTrash, onDelete, onDownload, busy, downloadError, narrow }) {
      if (data === null || data === undefined) {
        return h('div', { className: 'aqp-empty', role: 'status' }, t('state.empty.none'))
      }
      const { message, links, attachments, srcDoc } = data
      const fileAttachments = (attachments ?? []).filter((entry) => entry.kind === 'file' && entry.id !== undefined)
      const linkAttachments = (attachments ?? []).filter((entry) => entry.kind === 'link' && typeof entry.url === 'string')

      const openExternal = (raw) => {
        let parsed
        try {
          parsed = new URL(raw)
        } catch {
          return
        }
        if (parsed.protocol !== 'https:') return
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer')
      }

      const frame = h('iframe', {
        className: narrow ? 'aqp-frame aqp-frameFill' : 'aqp-frame',
        title: message.subject || t('list.noSubject'),
        // No allow-scripts and no allow-forms: an opaque origin with no active
        // content. Height is fixed, so the parent never measures the document.
        sandbox: '',
        referrerPolicy: 'no-referrer',
        srcDoc: srcDoc ?? '',
      })

      const actions = h(
        'div',
        { className: 'aqp-inline', style: { marginTop: 8 } },
        h(ToolbarButton, { onClick: () => onReply(message), disabled: busy }, t('action.reply')),
        h(ToolbarButton, { onClick: () => onReplyAll(message), disabled: busy }, t('action.replyAll')),
        h(ToolbarButton, { onClick: () => onForward(message), disabled: busy }, t('action.forward')),
        h(ToolbarButton, { onClick: () => onTrash(message), disabled: busy, tone: 'danger' }, t('action.trash')),
        h(ToolbarButton, { onClick: () => onDelete(message), disabled: busy, tone: 'danger' }, t('action.delete')),
      )

      const meta = h(
        'div',
        null,
        h(
          'div',
          { className: 'aqp-meta' },
          `${t('list.from')}: ${message.from?.name || ''} <${message.from?.email || ''}> · ${formatTime(message.createdAt)}`,
        ),
        h('div', { className: 'aqp-meta' }, `${t('list.to')}: ${(message.to ?? []).map((entry) => entry.email).join(', ')}`),
        (message.cc ?? []).length > 0
          ? h('div', { className: 'aqp-meta' }, `${t('confirm.cc')}: ${(message.cc ?? []).map((entry) => entry.email).join(', ')}`)
          : null,
      )

      const linkList =
        (links ?? []).length > 0
          ? h(
              'div',
              { className: narrow ? 'aqp-inline' : 'aqp-section' },
              narrow ? null : h('div', { style: { marginBottom: 4 } }, t('state.links')),
              links.map((link, index) =>
                h(
                  'button',
                  {
                    key: `${index}-${link.url}`,
                    type: 'button',
                    className: 'aqp-btn',
                    style: { marginRight: 6, marginTop: 4 },
                    onClick: () => openExternal(link.url),
                  },
                  link.text || link.url,
                ),
              ),
            )
          : null

      const attachmentList = h(
        'div',
        { className: narrow ? 'aqp-inline' : 'aqp-section' },
        narrow ? null : h('div', { style: { marginBottom: 4 } }, t('state.attachmentsTitle')),
        (attachments ?? []).length === 0 ? h('span', { className: 'aqp-muted' }, t('state.noAttachments')) : null,
        fileAttachments.map((entry) =>
          h(
            'span',
            { key: entry.id, className: 'aqp-chip' },
            `${entry.name} · ${formatBytes(entry.size)}`,
            h(
              'button',
              { type: 'button', className: 'aqp-btn', style: { padding: '1px 6px' }, disabled: busy, onClick: () => onDownload(message, entry) },
              t('action.download'),
            ),
          ),
        ),
        linkAttachments.map((entry, index) =>
          h(
            'span',
            { key: `${index}-${entry.name}`, className: 'aqp-chip' },
            entry.name,
            h(
              'button',
              { type: 'button', className: 'aqp-btn', style: { padding: '1px 6px' }, onClick: () => openExternal(entry.url) },
              t('action.openLink'),
            ),
          ),
        ),
        downloadError ? h('p', { className: 'aqp-muted aqp-error', role: 'alert' }, downloadError) : null,
      )

      if (narrow) {
        // One scroller only: the iframe owns vertical scrolling, so nothing
        // nests. Extras collapse above it instead of pushing it off-screen.
        const extraCount = (attachments ?? []).length + (links ?? []).length
        return h(
          'div',
          { className: 'aqp-readerColumn' },
          h('div', { className: 'aqp-readerMeta' }, meta, actions),
          extraCount > 0
            ? h(
                'details',
                { className: 'aqp-extras' },
                h(
                  'summary',
                  null,
                  `${t('state.attachmentsTitle')} ${(attachments ?? []).length} · ${t('state.links')} ${(links ?? []).length}`,
                ),
                linkList,
                attachmentList,
              )
            : null,
          h('div', { className: 'aqp-frameFillWrap' }, frame),
        )
      }

      return h(
        'div',
        { className: 'aqp-reader' },
        h(
          'div',
          { className: 'aqp-readerHead' },
          h('div', { className: 'aqp-subjectBig', 'aria-live': 'polite' }, message.subject || t('list.noSubject')),
          meta,
          actions,
        ),
        h('div', { className: 'aqp-frameWrap' }, frame),
        linkList,
        attachmentList,
      )
    }

    /** One header row: a fixed-width label, the value, and optional tools. */
    function ComposeRow({ label, htmlFor, tools, children }) {
      // A read-only row has no control to point at, so its label is plain text:
      // a <label> without a target is a broken association for a screen reader.
      const labelProps = htmlFor === undefined ? { className: 'aqp-composeLabel' } : { className: 'aqp-composeLabel', htmlFor }
      return h(
        'div',
        { className: 'aqp-composeRow' },
        h(htmlFor === undefined ? 'span' : 'label', labelProps, label),
        children,
        tools === undefined || tools === null ? null : h('div', { className: 'aqp-composeRowTools' }, tools),
      )
    }

    function PaperclipIcon() {
      return h(
        'svg',
        {
          width: 15,
          height: 15,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', { d: 'M20.5 11.5 12 20a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 18a2 2 0 0 1-3-3l8-8' }),
      )
    }

    /**
     * The compose sheet: one header bar (cancel, title, send), one row per
     * header field, a body that takes the rest of the pane, and the write tools
     * along the bottom edge.
     *
     * A reply cannot restate every field, so the rows show what the CLI will
     * decide on its own — the recipients it replies to and the subject it
     * carries over — as read-only values, instead of showing an input whose
     * value the panel would silently drop.
     */
    function Composer({ t, mode, message, account, onCancel, onStage, busy, onUpload, onDiscardUpload }) {
      const isNew = mode === 'new'
      const isReply = mode === 'reply' || mode === 'replyAll'
      const isForward = mode === 'forward'
      const [to, setTo] = useState('')
      const [cc, setCc] = useState('')
      const [bcc, setBcc] = useState('')
      const [showCc, setShowCc] = useState(false)
      const [showBcc, setShowBcc] = useState(false)
      const [subject, setSubject] = useState('')
      const [body, setBody] = useState('')
      const [replyAll, setReplyAll] = useState(mode === 'replyAll')
      const [includeAttachments, setIncludeAttachments] = useState(isForward)
      const [format, setFormat] = useState('PLAIN')
      const [uploads, setUploads] = useState([])
      const [uploading, setUploading] = useState(false)
      const [staging, setStaging] = useState(false)
      const [error, setError] = useState(null)
      const fileInput = useRef(null)
      const bodyInput = useRef(null)
      const toInput = useRef(null)

      // A reply starts typable, with the cursor in the body; writing or
      // forwarding starts at the recipient, the first empty field. Closing the
      // sheet gives the focus back to whatever opened it.
      useEffect(() => {
        const previous = typeof document === 'undefined' ? null : document.activeElement
        const target = isReply ? bodyInput.current : toInput.current
        target?.focus?.()
        return () => {
          // The layer behind is still inert while this one unmounts, so give
          // the focus back on the next frame.
          if (previous === null || previous === undefined) return
          if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => previous.focus?.())
          else previous.focus?.()
        }
      }, [isReply])

      const formats = isNew ? ['PLAIN', 'MARKDOWN'] : ['PLAIN', 'HTML']
      const selfEmail = typeof account?.email === 'string' ? account.email.trim().toLowerCase() : ''
      const separator = t('compose.listSeparator')
      const addressText = (entry) => (entry.name.length > 0 ? entry.name : entry.email)
      const addressFull = (entry) =>
        entry.name.length > 0 && entry.email.length > 0 ? `${entry.name} <${entry.email}>` : entry.name || entry.email

      // Who a reply reaches is decided by the CLI, so the sheet reports it
      // instead of offering an input. The display follows the reply-all toggle:
      // the sender alone, or the whole original thread minus this account.
      const recipients = useMemo(() => {
        if (!isReply || message === null || message === undefined) return []
        const seen = new Set()
        const list = []
        const add = (entry) => {
          if (entry === null || entry === undefined) return
          const email = typeof entry.email === 'string' ? entry.email.trim() : ''
          const name = typeof entry.name === 'string' ? entry.name.trim() : ''
          if (email.length === 0 && name.length === 0) return
          const key = (email || name).toLowerCase()
          if (key === selfEmail || seen.has(key)) return
          seen.add(key)
          list.push({ name, email })
        }
        add(message.from)
        if (replyAll || list.length === 0) {
          // Replying to your own message has no sender to answer, so fall back
          // to the recipients the original was addressed to.
          for (const entry of message.to ?? []) add(entry)
          if (replyAll) for (const entry of message.cc ?? []) add(entry)
        }
        return list
      }, [isReply, message, replyAll, selfEmail])

      const submit = () => {
        setError(null)
        if (staging || uploading) return
        const toList = splitAddresses(to)
        const ccList = splitAddresses(cc)
        const bccList = splitAddresses(bcc)
        const bad = firstInvalid(toList) ?? firstInvalid(ccList) ?? firstInvalid(bccList)
        if (bad !== undefined) {
          setError(t('compose.addressInvalid', { address: bad }))
          return
        }
        if (isNew) {
          if (toList.length === 0) {
            setError(t('compose.toRequired'))
            return
          }
          if (subject.trim().length === 0) {
            setError(t('compose.subjectRequired'))
            return
          }
          if (body.trim().length === 0) {
            setError(t('compose.bodyRequired'))
            return
          }
        } else if (isForward && toList.length === 0) {
          setError(t('compose.toRequired'))
          return
        } else if (body.trim().length === 0 && !isForward) {
          setError(t('compose.bodyRequired'))
          return
        }
        const attachments = () => uploads.map((entry) => ({ id: entry.id }))
        const request = {
          path: isNew ? '/send' : isReply ? '/reply' : '/forward',
          payload: isNew
            ? { to: toList, cc: ccList, bcc: bccList, subject: subject.trim(), body, bodyFormat: format, uploads: attachments() }
            : isReply
              ? { id: message.id, body, bodyFormat: format, replyAll, cc: ccList, bcc: bccList, uploads: attachments() }
              : { id: message.id, to: toList, cc: ccList, bcc: bccList, body, bodyFormat: format, includeAttachments, uploads: attachments() },
        }
        // A failed preview must land in the sheet, and the button must come
        // back regardless of how the promise settles.
        setStaging(true)
        void Promise.resolve()
          .then(() => onStage(request))
          .catch((failure) => setError(messageOf(failure, t)))
          .finally(() => setStaging(false))
      }

      const cancel = async () => {
        // Closing mid-stage would let the preview land afterwards and open a
        // review for a draft that is already gone.
        if (staging) return
        for (const entry of uploads) await onDiscardUpload(entry.id)
        onCancel()
      }

      // The title follows the reply-all toggle: the sheet must not claim a
      // wider audience than the checkbox actually asks for.
      const title = isNew
        ? t('compose.title')
        : isForward
          ? t('compose.forwardTitle')
          : replyAll
            ? t('compose.replyAllTitle')
            : t('compose.replyTitle')

      const rows = [
        h(
          ComposeRow,
          {
            key: 'to',
            label: t('compose.to'),
            htmlFor: isReply ? undefined : 'aqp-to',
            tools: [
              showCc
                ? null
                : h('button', { key: 'cc', type: 'button', className: 'aqp-composeMini', onClick: () => setShowCc(true) }, t('compose.cc')),
              showBcc
                ? null
                : h('button', { key: 'bcc', type: 'button', className: 'aqp-composeMini', onClick: () => setShowBcc(true) }, t('compose.bcc')),
            ],
          },
          isReply
            ? h(
                'span',
                {
                  className: 'aqp-composeValue aqp-composeWrap',
                  title: recipients.length === 0 ? t('compose.recipientUnknown') : recipients.map(addressFull).join(separator),
                },
                recipients.length === 0 ? t('compose.recipientUnknown') : recipients.map(addressText).join(separator),
              )
            : h('input', {
                id: 'aqp-to',
                ref: toInput,
                className: 'aqp-composeInput',
                value: to,
                onChange: (event) => setTo(event.currentTarget.value),
                placeholder: t('compose.addressHint'),
                autoComplete: 'off',
                spellCheck: false,
              }),
        ),
      ]

      if (showCc) {
        rows.push(
          h(
            ComposeRow,
            {
              key: 'cc',
              label: t('compose.cc'),
              htmlFor: 'aqp-cc',
              tools: [
                h(
                  'button',
                  {
                    key: 'hide',
                    type: 'button',
                    className: 'aqp-composeMini',
                    'aria-label': t('action.remove'),
                    title: t('action.remove'),
                    onClick: () => {
                      setShowCc(false)
                      setCc('')
                    },
                  },
                  '\u00d7',
                ),
              ],
            },
            h('input', {
              id: 'aqp-cc',
              className: 'aqp-composeInput',
              value: cc,
              onChange: (event) => setCc(event.currentTarget.value),
              placeholder: t('compose.addressHint'),
              autoComplete: 'off',
              spellCheck: false,
            }),
          ),
        )
      }

      if (showBcc) {
        rows.push(
          h(
            ComposeRow,
            {
              key: 'bcc',
              label: t('compose.bcc'),
              htmlFor: 'aqp-bcc',
              tools: [
                h(
                  'button',
                  {
                    key: 'hide',
                    type: 'button',
                    className: 'aqp-composeMini',
                    'aria-label': t('action.remove'),
                    title: t('action.remove'),
                    onClick: () => {
                      setShowBcc(false)
                      setBcc('')
                    },
                  },
                  '\u00d7',
                ),
              ],
            },
            h('input', {
              id: 'aqp-bcc',
              className: 'aqp-composeInput',
              value: bcc,
              onChange: (event) => setBcc(event.currentTarget.value),
              placeholder: t('compose.addressHint'),
              autoComplete: 'off',
              spellCheck: false,
            }),
          ),
        )
      }

      // The sending account is fixed: the CLI sends as whoever is signed in.
      rows.push(
        h(
          ComposeRow,
          { key: 'from', label: t('compose.from') },
          h(
            'span',
            { className: 'aqp-composeValue aqp-composeMuted', title: typeof account?.email === 'string' ? account.email : '' },
            typeof account?.email === 'string' && account.email.length > 0 ? account.email : t('compose.accountUnknown'),
          ),
        ),
      )

      // Only a brand new message has an editable subject: reply and forward
      // both let the CLI derive it from the original, so showing an input there
      // would promise an edit that never reaches the wire.
      rows.push(
        h(
          ComposeRow,
          {
            key: 'subject',
            label: t('compose.subject'),
            htmlFor: isNew ? 'aqp-subject' : undefined,
            tools: isNew
              ? undefined
              : [h('span', { key: 'auto', className: 'aqp-composeHint', title: t('compose.derivedHintTitle') }, t('compose.subjectAuto'))],
          },
          isNew
            ? h('input', {
                id: 'aqp-subject',
                className: 'aqp-composeInput',
                value: subject,
                onChange: (event) => setSubject(event.currentTarget.value),
                autoComplete: 'off',
                spellCheck: false,
              })
            : h('span', { className: 'aqp-composeValue', title: typeof message?.subject === 'string' ? message.subject : '' }, message?.subject || t('list.noSubject')),
        ),
      )

      const uploadList =
        uploads.length === 0
          ? null
          : h(
              'div',
              { className: 'aqp-composeUploads' },
              uploads.map((entry) =>
                h(
                  'span',
                  { key: entry.id, className: 'aqp-chip' },
                  `${entry.displayName} · ${formatBytes(entry.size)}`,
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'aqp-composeChipX',
                      'aria-label': t('action.remove'),
                      title: t('action.remove'),
                      onClick: async () => {
                        await onDiscardUpload(entry.id)
                        setUploads((current) => current.filter((item) => item.id !== entry.id))
                      },
                    },
                    '\u00d7',
                  ),
                ),
              ),
            )

      const footer = h(
        'div',
        { className: 'aqp-composeFoot' },
        h(
          'button',
          { type: 'button', className: 'aqp-composeTool', onClick: () => fileInput.current?.click(), disabled: uploading },
          h(PaperclipIcon, null),
          uploading ? h(Spinner) : null,
          uploading ? t('state.uploading') : t('action.addAttachment'),
        ),
        h(
          'label',
          { className: 'aqp-composeTool' },
          h('span', { className: 'aqp-sr' }, t('compose.format')),
          h(
            'select',
            {
              className: 'aqp-composeSelect',
              value: format,
              onChange: (event) => setFormat(event.currentTarget.value),
              'aria-label': t('compose.format'),
            },
            formats.map((value) => h('option', { key: value, value }, t(`compose.format.${value.toLowerCase()}`))),
          ),
          h('span', { className: 'aqp-composeChevron', 'aria-hidden': 'true' }, '\u25be'),
        ),
        h('span', { className: 'aqp-composeSpacer' }),
        isReply
          ? h(
              'label',
              { className: 'aqp-composeToggle' },
              h('input', {
                type: 'checkbox',
                checked: replyAll,
                onChange: (event) => setReplyAll(event.currentTarget.checked),
              }),
              t('compose.replyAll'),
            )
          : null,
        isForward
          ? h(
              'label',
              { className: 'aqp-composeToggle' },
              h('input', {
                type: 'checkbox',
                checked: includeAttachments,
                onChange: (event) => setIncludeAttachments(event.currentTarget.checked),
              }),
              t('compose.includeAttachments'),
            )
          : null,
        h('input', {
          ref: fileInput,
          type: 'file',
          multiple: true,
          style: { display: 'none' },
          onChange: async (event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            if (files.length === 0) return
            setUploading(true)
            setError(null)
            for (const file of files) {
              try {
                const record = await onUpload(file)
                if (record !== undefined) setUploads((current) => [...current, record])
              } catch (uploadError) {
                setError(messageOf(uploadError, t))
              }
            }
            setUploading(false)
          },
        }),
      )

      const onKeyDown = (event) => {
        if (event.key !== 'Escape') return
        // Escape belongs to the sheet: without stopping it here the narrow root
        // would drop the form without discarding its staged uploads.
        event.stopPropagation()
        if (staging) return
        void cancel()
      }

      const pending = busy === true || staging || uploading

      return h(
        'div',
        { className: 'aqp-compose', role: 'dialog', 'aria-labelledby': 'aqp-compose-title', onKeyDown },
        h(
          'div',
          { className: 'aqp-composeHead' },
          h(
            'button',
            { type: 'button', className: 'aqp-composeCancel', onClick: () => void cancel(), disabled: staging },
            t('action.cancel'),
          ),
          h('h2', { className: 'aqp-composeTitle', id: 'aqp-compose-title' }, title),
          h(
            'button',
            { type: 'button', className: 'aqp-composeSend', onClick: submit, disabled: pending },
            pending ? h(Spinner) : null,
            t('compose.send'),
          ),
        ),
        h('div', { className: 'aqp-composeFields' }, rows),
        h(
          'div',
          { className: 'aqp-composeBody' },
          h('textarea', {
            ref: bodyInput,
            className: 'aqp-composeTextarea',
            value: body,
            onChange: (event) => setBody(event.currentTarget.value),
            placeholder: t('compose.bodyPlaceholder'),
            'aria-label': t('compose.body'),
            spellCheck: false,
          }),
        ),
        uploadList,
        error === null ? null : h('p', { className: 'aqp-composeError', role: 'alert' }, error),
        footer,
      )
    }

    function ReviewDialog({ t, review, onConfirm, onCancel, busy, error, confirmString, onConfirmStringChange }) {
      const dialogRef = useRef(null)
      const previousFocus = useRef(null)

      useEffect(() => {
        previousFocus.current = document.activeElement
        const node = dialogRef.current
        const focusable = node?.querySelector('button, [href], input, select, textarea')
        focusable?.focus?.()
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onCancel()
            return
          }
          if (event.key !== 'Tab' || node === null || node === undefined) return
          const nodes = Array.from(node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(
            (entry) => !entry.disabled,
          )
          if (nodes.length === 0) return
          const first = nodes[0]
          const last = nodes[nodes.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('keydown', onKey, true)
          previousFocus.current?.focus?.()
        }
      }, [onCancel])

      if (review === null || review === undefined) return null
      const summary = review.summary ?? {}
      const expired = review.expired === true
      const rows = []

      const push = (key, label, value) => {
        if (value === undefined || value === null || value === '') return
        rows.push(
          h('div', { key, className: 'aqp-row' }, h('span', { className: 'aqp-rowKey' }, label), h('span', { className: 'aqp-rowValue' }, value)),
        )
      }

      const addressText = (list) => (Array.isArray(list) && list.length > 0 ? list.join(', ') : undefined)

      push('to', t('confirm.to'), addressText(summary.to))
      push('cc', t('confirm.cc'), addressText(summary.cc))
      push('bcc', t('confirm.bcc'), addressText(summary.bcc))
      push('subject', t('confirm.subject'), summary.subject)
      // A reply's recipients are derived by the CLI, so the only reply-specific
      // fact the review can state is whether it goes to everyone.
      if (summary.replyAll !== undefined) {
        push('replyAll', t('confirm.replyAll'), summary.replyAll === true ? t('confirm.yes') : t('confirm.no'))
      }
      push('body', t('confirm.bodyPreview'), summary.bodyPreview)
      if (summary.bodyLength !== undefined) {
        rows.push(
          h('div', { key: 'len', className: 'aqp-row' }, h('span', { className: 'aqp-rowKey' }, ' '), h('span', { className: 'aqp-rowValue aqp-muted' }, t('confirm.bodyLength', { length: String(summary.bodyLength) }))),
        )
      }
      if (Array.isArray(summary.attachments) && summary.attachments.length > 0) {
        push(
          'attachments',
          t('confirm.attachments'),
          summary.attachments.map((entry) => `${entry.name} · ${formatBytes(entry.size)} · ${entry.sha256Prefix}`).join('\n'),
        )
      }
      if (summary.id !== undefined && summary.subject === undefined) push('id', 'id', summary.id)
      if (summary.command !== undefined) push('command', t('confirm.confirmInstall'), summary.command)
      if (Array.isArray(summary.targets) && summary.targets.length > 0) push('targets', t('confirm.targets'), summary.targets.join('\n'))
      if (summary.note !== undefined) push('note', ' ', summary.note)
      if (summary.removed !== undefined) push('removed', ' ', `${summary.removed} · ${formatBytes(summary.freed ?? 0)}`)
      if (summary.cutoff !== undefined) push('cutoff', 'cutoff', summary.cutoff)

      const needsPhrase = review.action === 'delete-all'
      const confirmLabel = {
        send: t('confirm.confirmSend'),
        reply: t('confirm.confirmSend'),
        forward: t('confirm.confirmSend'),
        trash: t('confirm.confirmTrash'),
        delete: t('confirm.confirmDelete'),
        'delete-all': t('confirm.confirmDeleteAll'),
        logout: t('confirm.confirmLogout'),
        cleanup: t('confirm.confirmCleanup'),
        'install-cli-global': t('confirm.confirmInstall'),
        'install-skill': t('confirm.confirmInstall'),
      }[review.action] ?? t('action.confirm')

      return h(
        'div',
        { className: 'aqp-overlay', onPointerDown: (event) => { if (event.target === event.currentTarget) onCancel() } },
        h(
          'div',
          { className: 'aqp-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('confirm.title'), ref: dialogRef },
          h('div', { className: 'aqp-dialogHead' }, t('confirm.title')),
          h(
            'div',
            { className: 'aqp-dialogBody aqp-stack' },
            expired ? h('p', { className: 'aqp-notice aqp-error', role: 'alert' }, t('confirm.expired')) : null,
            rows,
            needsPhrase && !expired
              ? h(
                  'div',
                  { key: 'phrase', className: 'aqp-field' },
                  h('label', { htmlFor: 'aqp-phrase' }, t('confirm.confirmStringHint')),
                  h('input', {
                    id: 'aqp-phrase',
                    className: 'aqp-input aqp-grow',
                    value: confirmString,
                    onChange: (event) => onConfirmStringChange(event.currentTarget.value),
                    placeholder: t('confirm.confirmStringPlaceholder'),
                    autoComplete: 'off',
                    spellCheck: false,
                  }),
                )
              : null,
            review.action === 'install-skill' ? h('p', { className: 'aqp-muted' }, t('confirm.skillAudit')) : null,
            h('p', { className: 'aqp-muted', style: { fontSize: 12, margin: 0 } }, t('confirm.digestBound')),
            error !== null && error !== undefined ? h('p', { className: 'aqp-notice aqp-error', role: 'alert' }, error) : null,
          ),
          h(
            'div',
            { className: 'aqp-dialogFoot' },
            h(ToolbarButton, { key: 'cancel', onClick: onCancel }, expired ? t('confirm.cancel') : t('confirm.cancel')),
            expired
              ? h(ToolbarButton, { key: 'again', onClick: onCancel }, t('confirm.reReview'))
              : h(
                  'button',
                  {
                    key: 'confirm',
                    type: 'button',
                    className: 'aqp-btn aqp-btnPrimary',
                    onClick: onConfirm,
                    disabled: busy || (needsPhrase && confirmString !== 'DELETE ALL'),
                  },
                  busy ? h(Spinner) : null,
                  confirmLabel,
                ),
          ),
        ),
      )
    }

    /** Track the panel's own width, not the user agent: narrow windows count too. */
    function useNarrow(ref) {
      const [narrow, setNarrow] = useState(false)
      useEffect(() => {
        const node = ref.current
        if (node === null || node === undefined) return undefined
        const apply = (width) => {
          if (Number.isFinite(width) && width > 0) setNarrow(width < 768)
        }
        apply(node.clientWidth)
        if (typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver((entries) => {
          for (const entry of entries) apply(entry.contentRect.width)
        })
        observer.observe(node)
        return () => observer.disconnect()
      }, [ref])
      return narrow
    }

    /**
     * One screen of the narrow drill-down. Layers stay mounted and slide, so
     * going back never refetches the list and never loses its scroll position.
     */
    function Layer({ index, depth, children }) {
      const ref = useRef(null)
      const active = index === depth
      useEffect(() => {
        const node = ref.current
        if (node === null || node === undefined) return
        // Off-screen layers must leave the tab order and the accessibility tree.
        if ('inert' in node) node.inert = !active
      }, [active])
      return h(
        'div',
        {
          ref,
          className: 'aqp-layer',
          'data-active': active ? 'true' : 'false',
          'aria-hidden': active ? undefined : 'true',
          style: { transform: `translateX(${(index - depth) * 100}%)` },
        },
        children,
      )
    }

    function LayerHead({ t, title, onBack, trailing }) {
      return h(
        'div',
        { className: 'aqp-layerHead' },
        onBack === undefined
          ? null
          : h(
              'button',
              { type: 'button', className: 'aqp-backBtn', onClick: onBack, 'aria-label': t('action.back'), title: t('action.back') },
              '\u2039',
            ),
        h('span', { className: 'aqp-layerTitle' }, title),
        trailing ?? null,
      )
    }

    function FolderScreen({ t, counts, countsLoading, countsError, onOpen, onOpenSettings }) {
      const folders = ['inbox', 'sent', 'trash', 'spam']
      return h(
        'div',
        { className: 'aqp-folderScreen' },
        h(
          'div',
          { className: 'aqp-layerHead' },
          h('span', { className: 'aqp-layerTitle' }, t('panel.brand')),
          h('button', { type: 'button', className: 'aqp-btn', onClick: onOpenSettings }, t('panel.settings')),
        ),
        countsError !== null && countsError !== undefined
          ? h('p', { className: 'aqp-notice aqp-error', role: 'alert', style: { margin: '8px 12px 0' } }, countsError)
          : null,
        h(
          'div',
          { className: 'aqp-scroll' },
          folders.map((name) => {
            const entry = counts?.[name]
            const unread = typeof entry?.unread === 'number' ? entry.unread : null
            // Nothing unread means no badge at all: a row of zeroes is noise.
            const label = unread === null ? (countsLoading ? '\u2026' : '') : unread > 0 ? (entry.capped ? `${unread}+` : String(unread)) : ''
            const spoken = unread !== null && unread > 0
              ? t('folder.countAria', { name: t(`folder.${name}`), count: entry.capped ? `${unread}+` : String(unread) })
              : t(`folder.${name}`)
            return h(
              'button',
              {
                key: name,
                type: 'button',
                className: 'aqp-folderRow',
                'aria-label': spoken,
                onClick: () => onOpen(name),
              },
              h('span', { className: 'aqp-grow' }, t(`folder.${name}`)),
              label === '' ? null : h('span', { className: 'aqp-unread', 'aria-hidden': 'true' }, label),
              h('span', { className: 'aqp-chevron', 'aria-hidden': 'true' }, '\u203a'),
            )
          }),
        ),
      )
    }

    // ------------------------------------------------------------------ panel
    function MailPanel(props) {
      const { t } = props
      const [doctor, setDoctor] = useState(null)
      const [doctorError, setDoctorError] = useState(null)
      const [loadingDoctor, setLoadingDoctor] = useState(true)
      const [login, setLogin] = useState(null)
      const [folder, setFolder] = useState('inbox')
      const [items, setItems] = useState([])
      const [pagination, setPagination] = useState({ hasMore: false })
      const [listLoading, setListLoading] = useState(false)
      const [listError, setListError] = useState(null)
      const [selectedId, setSelectedId] = useState(null)
      const [message, setMessage] = useState(null)
      const [messageLoading, setMessageLoading] = useState(false)
      const [messageError, setMessageError] = useState(null)
      const [composer, setComposer] = useState(null)
      const [review, setReview] = useState(null)
      const [reviewError, setReviewError] = useState(null)
      const [reviewBusy, setReviewBusy] = useState(false)
      const [confirmString, setConfirmString] = useState('')
      const [notice, setNotice] = useState(null)

      useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 6000)
        return () => clearTimeout(timer)
      }, [notice])
      const [account, setAccount] = useState(null)
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [cleanupResult, setCleanupResult] = useState(null)
      const [downloadError, setDownloadError] = useState(null)
      const [query, setQuery] = useState('')
      const [searchMode, setSearchMode] = useState(false)
      const [scope, setScope] = useState('SEARCH_IN_ALL')
      const [unreadOnly, setUnreadOnly] = useState(false)
      const abortRef = useRef(null)
      const itemsRef = useRef([])
      const rootRef = useRef(null)
      const signals = useMailSignals()
      const seenVersion = useRef(undefined)
      const refreshTimer = useRef(undefined)
      const narrow = useNarrow(rootRef)
      const loadedKey = useRef('')
      const countsFetchedAt = useRef(0)
      const previousNarrow = useRef(false)
      const [mobileLayer, setMobileLayer] = useState('folders')
      const [counts, setCounts] = useState(null)
      const [countsLoading, setCountsLoading] = useState(false)
      const [countsError, setCountsError] = useState(null)

      itemsRef.current = items

      const depth = composer !== null ? 3 : mobileLayer === 'reader' ? 2 : mobileLayer === 'list' ? 1 : 0

      const gate = useMemo(() => {
        if (loadingDoctor && doctor === null) return 'loading'
        if (doctor === null) return 'error'
        if (doctor.cli?.ok !== true) return 'cliMissing'
        const state = doctor.auth?.state
        if (state === 'logged_in') return 'ready'
        if (state === 'token_invalid') return 'tokenInvalid'
        if (state === 'credential_unreadable') return 'credentialUnreadable'
        if (state === 'not_logged_in') return 'notLoggedIn'
        return 'error'
      }, [doctor, loadingDoctor])

      const refreshDoctor = useCallback(async () => {
        setLoadingDoctor(true)
        setDoctorError(null)
        try {
          const payload = await apiRequest('/doctor')
          setDoctor(payload)
        } catch (error) {
          setDoctor(null)
          setDoctorError(error)
        } finally {
          setLoadingDoctor(false)
        }
      }, [])

      useEffect(() => {
        void refreshDoctor()
      }, [refreshDoctor])

      // Login drives phase polling against the single-flight host job.
      const loginActive = login !== null && login !== undefined && (login.phase === 'starting' || login.phase === 'awaiting_user')
      useEffect(() => {
        if (!loginActive) return undefined
        let cancelled = false
        const timer = setInterval(async () => {
          try {
            const payload = await apiRequest('/login', { method: 'POST', json: {} })
            if (cancelled) return
            setLogin(payload)
            if (payload.phase === 'authorized') {
              setNotice(t('login.authorized'))
              void refreshDoctor()
            }
          } catch {
            // A transient failure only delays the next poll.
          }
        }, 1000)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [loginActive, refreshDoctor])

      const startLogin = useCallback(async () => {
        try {
          const payload = await apiRequest('/login', { method: 'POST', json: {} })
          setLogin(payload)
        } catch (error) {
          setLogin({ phase: 'failed', error: messageOf(error, t) })
        }
      }, [t])

      // Filters live in a ref so `loadList` stays stable: typing in the search
      // box must not re-run the folder effect on every keystroke.
      const filters = useRef({ query, scope, searchMode, unreadOnly })
      filters.current = { query, scope, searchMode, unreadOnly }

      const loadList = useCallback(
        async (options = {}) => {
          const cursor = options.cursor
          const active = filters.current
          if (active.searchMode && active.query.trim().length === 0) return
          const controller = new AbortController()
          abortRef.current?.abort()
          abortRef.current = controller
          setListLoading(true)
          setListError(null)
          try {
            const params = new URLSearchParams()
            if (active.searchMode) {
              params.set('q', active.query.trim())
              params.set('searchIn', active.scope)
            } else {
              params.set('dir', folder)
            }
            params.set('limit', '20')
            if (active.unreadOnly) params.set('isUnread', 'true')
            if (cursor !== undefined) params.set('cursor', cursor)
            const payload = await apiRequest(`/${active.searchMode ? 'search' : 'list'}?${params.toString()}`, {
              signal: controller.signal,
            })
            setItems((current) => (cursor === undefined ? payload.items : [...current, ...payload.items]))
            setPagination(payload.pagination ?? { hasMore: false })
          } catch (error) {
            if (error?.name !== 'AbortError') {
              // Let the next layer change retry instead of caching the failure.
              loadedKey.current = ''
              setListError(messageOf(error, t))
            }
          } finally {
            setListLoading(false)
          }
        },
        [folder, t],
      )

      // A folder or mode change closes the reader and drops back to the list.
      useEffect(() => {
        setSelectedId(null)
        setMessage(null)
        setMobileLayer((layer) => (layer === 'reader' ? 'list' : layer))
      }, [folder, searchMode])

      // Load once per folder, and on narrow only once the list is reachable:
      // opening the panel on a phone must not spend a request on the inbox.
      useEffect(() => {
        if (gate !== 'ready' || searchMode) return
        if (narrow && mobileLayer === 'folders') return
        const key = `dir:${folder}`
        if (loadedKey.current === key) return
        loadedKey.current = key
        void loadList()
        if (doctor?.features?.prefetchFolders !== false) void prefetchOtherFolders(folder)
      }, [doctor, gate, folder, mobileLayer, narrow, searchMode, loadList])

      // Entering narrow mode with a message open should show that message.
      useEffect(() => {
        const was = previousNarrow.current
        previousNarrow.current = narrow
        if (narrow && !was) setMobileLayer(selectedId !== null ? 'reader' : 'folders')
      }, [narrow, selectedId])

      const loadCounts = useCallback(async (force = false) => {
        setCountsLoading(true)
        setCountsError(null)
        try {
          const payload = await apiRequest(force ? '/counts?refresh=1' : '/counts')
          countsFetchedAt.current = Date.now()
          unreadFetchedAt = countsFetchedAt.current
          setCounts(payload.folders ?? {})
          if (typeof payload.folders?.inbox?.unread === 'number') mailSignals.setUnread(payload.folders.inbox.unread)
        } catch (error) {
          // A Host from before this route existed simply has no counts; that is
          // not an error worth a banner, only a missing number.
          if (error?.status === 404) setCounts({})
          else setCountsError(messageOf(error, t))
        } finally {
          setCountsLoading(false)
        }
      }, [t])

      // The folder screen re-reads its badges whenever the data could have
      // moved. The Host drops its counts cache on every new-mail event, so a
      // re-read is cheap and cannot answer with a stale number. Ten minutes,
      // not one: a four-folder refresh costs four of the ten requests the
      // account permits per minute.
      const COUNTS_REFRESH_MS = 10 * 60_000
      useEffect(() => {
        if (!narrow || mobileLayer !== 'folders') return
        if (doctor?.features?.unreadCounts !== true) return
        if (Date.now() - countsFetchedAt.current < COUNTS_REFRESH_MS) return
        void loadCounts(false)
      }, [counts, doctor, loadCounts, mobileLayer, narrow])

      const scheduleListRefresh = useCallback(() => {
        if (refreshTimer.current !== undefined) clearTimeout(refreshTimer.current)
        refreshTimer.current = setTimeout(() => {
          refreshTimer.current = undefined
          void loadList()
        }, 1500)
      }, [loadList])

      useEffect(
        () => () => {
          if (refreshTimer.current !== undefined) clearTimeout(refreshTimer.current)
        },
        [],
      )

      // A new-mail batch from the watcher: announce it, nudge the inbox badge,
      // and refresh the list only when the list is the thing on screen.
      useEffect(() => {
        if (seenVersion.current === signals.version) return
        const firstObservation = seenVersion.current === undefined
        seenVersion.current = signals.version
        if (firstObservation) return
        const count = Array.isArray(signals.batch) ? signals.batch.length : 0
        if (count === 0) return
        setNotice(t('state.newMail', { count: String(count) }))
        setCounts((current) =>
          current === null || current === undefined
            ? current
            : { ...current, inbox: { unread: (current.inbox?.unread ?? 0) + count, capped: current.inbox?.capped === true } },
        )
        if (!narrow || mobileLayer !== 'folders') scheduleListRefresh()
      }, [mobileLayer, narrow, scheduleListRefresh, signals, t])

      const refreshCounts = useCallback(() => {
        countsFetchedAt.current = 0
        setCounts(null)
        // One cheap inbox-only read keeps the sidebar dot honest after a write.
        void refreshUnreadSignal()
      }, [])

      // 300ms debounce; a short query is not searched at all.
      useEffect(() => {
        if (gate !== 'ready' || !searchMode) return undefined
        if (query.trim().length === 0) return undefined
        const timer = setTimeout(() => {
          void loadList()
        }, 300)
        return () => clearTimeout(timer)
      }, [gate, searchMode, query, scope, unreadOnly, loadList])

      // Poll the list while the tab is visible and nothing modal is open.
      useEffect(() => {
        if (gate !== 'ready' || searchMode) return undefined
        const interval = Number(doctor?.ui?.listPollMs ?? 120_000)
        if (!Number.isFinite(interval) || interval <= 0) return undefined
        const timer = setInterval(() => {
          if (document.visibilityState !== 'visible') return
          if (review !== null || composer !== null || settingsOpen) return
          if (narrow && mobileLayer === 'folders') return
          void loadList()
        }, interval)
        return () => clearInterval(timer)
      }, [composer, doctor, gate, loadList, mobileLayer, narrow, review, searchMode, settingsOpen])

      const openMessage = useCallback(
        async (id) => {
          setSelectedId(id)
          setMobileLayer('reader')
          setMessage(null)
          setMessageLoading(true)
          setMessageError(null)
          setDownloadError(null)
          const wasUnread = itemsRef.current.some((item) => item.id === id && item.isRead !== true)
          try {
            const payload = await apiRequest(`/message?id=${encodeURIComponent(id)}`)
            setMessage(payload)
            if (wasUnread) {
              // `+read` marks it read on the server, so mirror that locally
              // instead of spending another call on it.
              mailSignals.bumpUnread(-1)
              setItems((current) => current.map((item) => (item.id === id ? { ...item, isRead: true } : item)))
              setCounts((current) =>
                current === null || current === undefined
                  ? current
                  : { ...current, inbox: { ...current.inbox, unread: Math.max(0, (current.inbox?.unread ?? 1) - 1) } },
              )
            }
          } catch (error) {
            setMessageError(messageOf(error, t))
          } finally {
            setMessageLoading(false)
          }
        },
        [t],
      )

      useEffect(() => {
        if (gate !== 'ready' || account !== null) return
        if (!settingsOpen && composer === null) return
        apiRequest('/account')
          .then(setAccount)
          .catch(() => setAccount(null))
      }, [account, composer, gate, settingsOpen])

      const uploadFile = useCallback(
        async (file) => {
          const response = await fetch(`${API}/attachments?name=${encodeURIComponent(file.name)}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/octet-stream' },
            body: file,
          })
          const text = await response.text()
          let payload = {}
          if (text.length > 0) {
            try {
              payload = JSON.parse(text)
            } catch {
              payload = {}
            }
          }
          if (!response.ok) {
            const error = new Error(payload?.error?.message ?? `upload failed with ${response.status}`)
            error.status = response.status
            error.code = payload?.error?.code
            throw error
          }
          return payload.uploads?.[0]
        },
        [],
      )

      const discardUpload = useCallback(async (uploadId) => {
        try {
          await apiRequest('/attachments/discard', { method: 'POST', json: { uploadId } })
        } catch {
          // A missing staging entry is already the desired state.
        }
      }, [])

      const stage = useCallback(
        async ({ path, payload, action, kind }) => {
          setReviewError(null)
          setConfirmString('')
          try {
            const pending = await apiRequest(path, { method: 'POST', json: payload })
            setReview({
              action: pending.action ?? action,
              summary: pending.summary ?? {},
              confirmToken: pending.confirmToken,
              expiresAt: Date.now() + Number(pending.expiresIn ?? 120) * 1000,
              path,
              payload,
              kind,
            })
          } catch (error) {
            setReviewError(messageOf(error, t))
            setNotice(messageOf(error, t))
          }
        },
        [t],
      )

      const confirmReview = useCallback(async () => {
        if (review === null) return
        setReviewBusy(true)
        setReviewError(null)
        // A compose review closes the sheet on success; every other write is a
        // change to what the reader shows.
        const composed = review.kind === 'compose'
        try {
          const json = { ...review.payload, confirmToken: review.confirmToken }
          if (review.action === 'delete-all') json.confirmString = confirmString
          const result = await apiRequest(review.path, { method: 'POST', json })
          setReview(null)
          if (composed) setComposer(null)
          if (review.action === 'logout') {
            setSettingsOpen(false)
            setAccount(null)
            setDoctor(null)
            await refreshDoctor()
            return
          }
          if (review.action === 'cleanup') {
            setCleanupResult(result)
          } else if (review.action === 'install-cli-global' || review.action === 'install-skill') {
            setNotice(result.ok === true ? t('confirm.confirmInstall') : t('error.generic'))
            setSettingsOpen(false)
            await refreshDoctor()
          } else {
            setMessage(null)
            setSelectedId(null)
            // The reader is empty once the write lands. On a phone that must
            // fall back to the list, not strand the reader layer on blank space.
            setMobileLayer((layer) => (layer === 'reader' ? 'list' : layer))
            // A write changes what the folder screen should report.
            refreshCounts()
            // Say it now: the list reload can take a round trip, and the reader
            // is already empty.
            if (composed) setNotice(t('compose.sent'))
            await loadList()
          }
        } catch (error) {
          const expired = error?.status === 409
          setReview((current) => (current === null ? current : { ...current, expired }))
          setReviewError(messageOf(error, t))
        } finally {
          setReviewBusy(false)
        }
      }, [confirmString, loadList, refreshDoctor, review, t])

      const download = useCallback(
        async (target, attachment) => {
          setDownloadError(null)
          try {
            const response = await fetch(`${API}/attachment/file`, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ msgId: target.id, attId: attachment.id }),
            })
            if (!response.ok) {
              let payload = {}
              try {
                payload = await response.json()
              } catch {
                payload = {}
              }
              const error = new Error(payload?.error?.message ?? `download failed with ${response.status}`)
              error.status = response.status
              error.code = payload?.error?.code
              throw error
            }
            const blob = await response.blob()
            const disposition = response.headers.get('content-disposition') ?? ''
            const match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
            const name = match !== null ? decodeURIComponent(match[1]) : attachment.name
            const url = URL.createObjectURL(blob)
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = name
            anchor.rel = 'noopener'
            anchor.click()
            setTimeout(() => URL.revokeObjectURL(url), 10_000)
          } catch (error) {
            setDownloadError(messageOf(error, t))
          }
        },
        [t],
      )

      const trashMessage = useCallback(
        async (target) => {
          await stage({ path: '/trash', payload: { id: target.id }, action: 'trash', kind: 'mutate' })
        },
        [stage],
      )

      const deleteMessage = useCallback(
        async (target) => {
          await stage({ path: '/delete', payload: { id: target.id }, action: 'delete', kind: 'mutate' })
        },
        [stage],
      )

      const stageDeleteAll = useCallback(async () => {
        await stage({ path: '/delete-all', payload: { confirmString: 'DELETE ALL' }, action: 'delete-all', kind: 'mutate' })
      }, [stage])

      const stageLogout = useCallback(async () => {
        await stage({ path: '/logout', payload: {}, action: 'logout', kind: 'auth' })
      }, [stage])

      const stageCleanup = useCallback(async () => {
        await stage({ path: '/attachments/cleanup', payload: {}, action: 'cleanup', kind: 'auth' })
      }, [stage])

      const stageInstallSkill = useCallback(async () => {
        await stage({ path: '/install-skill', payload: {}, action: 'install-skill', kind: 'install' })
      }, [stage])

      const stageInstallCli = useCallback(async () => {
        await stage({ path: '/install-cli-global', payload: {}, action: 'install-cli-global', kind: 'install' })
      }, [stage])

      const copyInstallCommand = useCallback(async () => {
        try {
          await navigator.clipboard.writeText('npm install -g @tencent-qqmail/agently-cli@1.0.18')
          setNotice(t('env.cliMissing.copyCommand'))
        } catch {
          setNotice(t('env.cliMissing.command'))
        }
      }, [t])

      const onRootKeyDown = (event) => {
        if (event.key !== 'Escape' || !narrow) return
        if (composer !== null) {
          setComposer(null)
          return
        }
        if (settingsOpen) {
          setSettingsOpen(false)
          return
        }
        if (mobileLayer === 'reader') {
          setMobileLayer('list')
          return
        }
        if (mobileLayer === 'list') setMobileLayer('folders')
      }

      const emptyKey = searchMode
        ? 'state.empty.search'
        : folder === 'inbox'
          ? 'state.empty.inbox'
          : 'state.empty.none'

      const listTools = [
        h(
          'div',
          { key: 'search', className: 'aqp-toolbar' },
          h('input', {
            className: 'aqp-input aqp-grow',
            placeholder: t('list.searchPlaceholder'),
            'aria-label': t('list.search'),
            value: query,
            onChange: (event) => setQuery(event.currentTarget.value),
            onKeyDown: (event) => {
              if (event.nativeEvent?.isComposing === true || event.isComposing === true) return
              if (event.key === 'Enter') {
                if (query.trim().length === 0) setSearchMode(false)
                else setSearchMode(true)
              }
            },
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'aqp-btn',
              onClick: () => {
                if (query.trim().length === 0) {
                  setSearchMode(false)
                  void loadList()
                  return
                }
                setSearchMode(true)
                void loadList()
              },
            },
            t('list.search'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'aqp-btn',
              onClick: () => {
                setUnreadOnly((value) => !value)
              },
              'aria-pressed': unreadOnly ? 'true' : 'false',
            },
            t('list.unreadOnly'),
          ),
          narrow ? null : h(ToolbarButton, { onClick: () => void loadList() }, t('action.refresh')),
        ),
        h(
          'div',
          { key: 'filters', className: 'aqp-toolbar', style: { paddingTop: 0 } },
          searchMode
            ? h(
                'select',
                {
                  className: 'aqp-select',
                  value: scope,
                  onChange: (event) => {
                    setScope(event.currentTarget.value)
                  },
                  'aria-label': t('list.search'),
                },
                h('option', { value: 'SEARCH_IN_ALL' }, t('list.scope.all')),
                h('option', { value: 'SEARCH_IN_SUBJECT' }, t('list.scope.subject')),
                h('option', { value: 'SEARCH_IN_CONTENT' }, t('list.scope.content')),
              )
            : null,
          searchMode
            ? h(
                ToolbarButton,
                {
                  onClick: () => {
                    setSearchMode(false)
                    setQuery('')
                    loadedKey.current = ''
                  },
                },
                t('list.clearFilter'),
              )
            : null,
          h(ToolbarButton, { onClick: () => setComposer({ mode: 'new' }) }, t('action.send')),
          folder === 'trash' && !searchMode
            ? h(ToolbarButton, { onClick: () => void stageDeleteAll(), tone: 'danger' }, t('action.deleteAll'))
            : null,
          h('span', { className: 'aqp-grow' }),
          listLoading && items.length > 0 ? h(Spinner, { key: 'busy' }) : null,
          h('span', { className: 'aqp-muted', style: { fontSize: 12 } }, t('list.count', { count: String(items.length) })),
        ),
      ]

      const listBody = [
        listError !== null
          ? h('p', { key: 'err', className: 'aqp-notice aqp-error', role: 'alert', style: { margin: '0 8px 8px' } }, listError)
          : null,
        h(MessageList, {
          key: 'items',
          t,
          items,
          selectedId,
          onSelect: (id) => void openMessage(id),
          onLoadMore: () => void loadList({ cursor: pagination.nextCursor }),
          hasMore: pagination.hasMore === true && pagination.nextCursor !== undefined,
          loading: listLoading,
          emptyKey,
        }),
      ]

      const selectedItem = selectedId === null ? undefined : items.find((item) => item.id === selectedId)
      // The reader pane. With nothing selected it points back at the list
      // rather than showing an empty surface, which is what a finished write
      // (send, reply, trash) falls back to.
      const readerView = (isNarrow) => {
        if (selectedId === null) return h('div', { className: 'aqp-empty', role: 'status' }, t('state.empty.reader'))
        if (messageLoading) return h(ReaderSkeleton, { t, item: selectedItem })
        if (messageError !== null) {
          return h(
            'div',
            { className: 'aqp-empty' },
            h(
              'div',
              { className: 'aqp-stack' },
              h('p', null, messageError),
              h(ToolbarButton, { onClick: () => void openMessage(selectedId) }, t('error.retry')),
            ),
          )
        }
        return h(Reader, {
          t,
          data: message,
          busy: reviewBusy,
          downloadError,
          narrow: isNarrow === true,
          onReply: (target) => setComposer({ mode: 'reply', message: target }),
          onReplyAll: (target) => setComposer({ mode: 'replyAll', message: target }),
          onForward: (target) => setComposer({ mode: 'forward', message: target }),
          onTrash: (target) => void trashMessage(target),
          onDelete: (target) => void deleteMessage(target),
          onDownload: (target, attachment) => void download(target, attachment),
        })
      }

      const composerEl =
        composer === null
          ? null
          : h(Composer, {
              t,
              mode: composer.mode,
              message: composer.message ?? null,
              account,
              onCancel: () => setComposer(null),
              onUpload: uploadFile,
              onDiscardUpload: discardUpload,
              busy: reviewBusy,
              onStage: async (request) => {
                await stage({ ...request, kind: 'compose' })
              },
            })

      const settingsEl = settingsOpen
        ? h(SettingsPopover, {
            key: 'settings',
            t,
            account,
            skill: doctor?.skill,
            watchState: signals.watchState ?? doctor?.watch?.state ?? 'stopped',
            allowSkillInstall: doctor?.features?.skillInstall === true,
            cleanupResult,
            onClose: () => setSettingsOpen(false),
            onLogout: () => void stageLogout(),
            onCleanup: () => void stageCleanup(),
            onInstallSkill: () => void stageInstallSkill(),
          })
        : null

      const reviewEl = h(ReviewDialog, {
        key: 'review',
        t,
        review,
        onConfirm: () => void confirmReview(),
        onCancel: () => {
          setReview(null)
          setReviewError(null)
        },
        busy: reviewBusy,
        error: reviewError,
        confirmString,
        onConfirmStringChange: setConfirmString,
      })

      const body = []

      if (gate === 'loading') {
        body.push(h('div', { key: 'gate', className: 'aqp-gate', role: 'status' }, h(Spinner), t('state.loading')))
      } else if (gate !== 'ready') {
        body.push(
          h(EnvGate, {
            key: 'gate',
            state: gate,
            doctor,
            t,
            onRetry: () => void refreshDoctor(),
            onStartLogin: () => void startLogin(),
            login,
            onCopyCommand: () => void copyInstallCommand(),
            onInstallCli: () => void stageInstallCli(),
            allowGlobalInstall: doctor?.features?.globalInstall === true,
          }),
        )
      } else if (narrow) {
        body.push(
          h(
            'div',
            { key: 'track', className: 'aqp-narrowTrack' },
            h(
              Layer,
              { key: 'folders', index: 0, depth },
              h(FolderScreen, {
                t,
                counts,
                countsLoading,
                countsError,
                onOpen: (name) => {
                  setSearchMode(false)
                  setQuery('')
                  setFolder(name)
                  setMobileLayer('list')
                },
                onOpenSettings: () => setSettingsOpen(true),
              }),
            ),
            h(
              Layer,
              { key: 'list', index: 1, depth },
              h(LayerHead, {
                t,
                title: searchMode ? t('list.search') : t(`folder.${folder}`),
                onBack: () => setMobileLayer('folders'),
                trailing: h(ToolbarButton, { onClick: () => void loadList() }, t('action.refresh')),
              }),
              listTools,
              listBody,
            ),
            h(
              Layer,
              { key: 'reader', index: 2, depth },
              h(LayerHead, {
                t,
                title: message?.message?.subject || t(`folder.${folder}`),
                onBack: () => setMobileLayer('list'),
              }),
              readerView(true),
            ),
            composerEl === null ? null : h(Layer, { key: 'compose', index: 3, depth }, composerEl),
          ),
        )
        if (settingsEl !== null) body.push(settingsEl)
        body.push(reviewEl)
      } else {
        const listPane = h('div', { key: 'list', className: 'aqp-listPane' }, listTools, listBody)
        const readerPane = h(
          'div',
          { key: 'reader', className: 'aqp-reader' },
          composerEl === null ? readerView(false) : composerEl,
        )
        body.push(
          h(FolderRail, {
            key: 'rail',
            folder,
            t,
            onSelect: (name) => {
              setSearchMode(false)
              setQuery('')
              setFolder(name)
            },
            onOpenSettings: () => setSettingsOpen((value) => !value),
          }),
          h('div', { key: 'main', className: 'aqp-main' }, listPane, readerPane),
        )
        if (settingsEl !== null) body.push(settingsEl)
        body.push(reviewEl)
      }

      if (notice !== null) {
        body.push(
          h(
            'div',
            {
              key: 'notice',
              className: 'aqp-notice',
              role: 'status',
              style: { position: 'absolute', bottom: 8, right: 8, maxWidth: 360, pointerEvents: 'none' },
            },
            notice,
          ),
        )
      }

      return h(
        'div',
        {
          ref: rootRef,
          className: narrow ? 'aqp-root aqp-narrow' : 'aqp-root',
          'data-narrow': narrow ? 'true' : 'false',
          style: { position: 'relative' },
          onKeyDown: onRootKeyDown,
        },
        body,
      )
    }

    // ------------------------------------------------------------------ apply
    return {
      inject: ['slots', 'layout', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${NS}: dictionaries`)

        panelText = t

        // One poller for the whole client half, independent of whether a panel
        // is mounted: the sidebar icon has to light up while the panel is shut.
        ctx.effect(() => {
          if (typeof document === 'undefined' || typeof window === 'undefined') return () => {}
          let cancelled = false
          let timer
          let seq = 0
          // The dot must reflect unread mail that existed before this page load,
          // not only mail that arrives while the page is open. This is the only
          // count read on page load: warming the inbox list as well would spend
          // two of the ten requests the account allows per minute before the
          // panel is even opened.
          void refreshUnreadSignal()
          const onVisibility = () => {
            if (document.visibilityState === 'visible') void refreshUnreadSignal()
          }
          document.addEventListener?.('visibilitychange', onVisibility)
          const tick = async () => {
            if (cancelled) return
            if (document.visibilityState === 'visible') {
              try {
                const payload = await apiRequest(`/events?since=${seq}`)
                if (!cancelled && payload !== null && typeof payload === 'object') {
                  const next = Number(payload.seq)
                  if (Number.isFinite(next)) seq = next
                  mailSignals.setWatchState(typeof payload.watch?.state === 'string' ? payload.watch.state : 'stopped')
                  const fresh = Array.isArray(payload.events) ? payload.events : []
                  mailSignals.push(fresh.filter((event) => event !== null && typeof event === 'object' && event.dir === 'inbox'))
                }
              } catch {
                // A Host without the route, or a transient failure: retry on the
                // next tick and say nothing to the reader.
              }
            }
            if (!cancelled) timer = setTimeout(tick, EVENT_POLL_MS)
          }
          timer = setTimeout(tick, EVENT_POLL_MS)
          return () => {
            cancelled = true
            clearTimeout(timer)
            document.removeEventListener?.('visibilitychange', onVisibility)
          }
        }, `${NS}: new-mail polling`)

        ctx.effect(() => {
          const tagId = `${NS}/panel.css`
          if (typeof document === 'undefined') return () => {}
          if (document.querySelector(`style[data-plugin-css=${JSON.stringify(tagId)}]`) !== null) return () => {}
          const tag = document.createElement('style')
          tag.dataset.plugin = NS
          tag.dataset.pluginCss = tagId
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => {
            tag.remove()
          }
        }, `${NS}: panel styles`)

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 35,
              locale: NS,
              // A thunk lets the sidebar re-read the label on a locale change;
              // the string fallback covers a runtime that reads it once.
              label: () => t('panel.title'),
            },
            MailIcon,
          ),
        )

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
            },
            MailPanel,
          ),
        )
      },
    }
  },
})
