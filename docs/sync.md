# 个人同步与双人合编

## 入口与工作副本

在工程菜单或保存菜单中选择**同步与协作**。初始状态关闭，无需账号。选择当前工程副本后才能创建同步项目或分享。加入者需要单独确认接收，加入时不会发送自己原来的工程。

同步期间，工程标题旁会显示状态。编辑器为副本保留独立的撤销、重做和剪贴板。撤销与重做也是编辑，会传给另一端。原工程及其自动草稿保留在本机，协作副本不会替换原工程的自动草稿。

- **停止共享**或**断开文件夹**立即停止本页后续同步，当前副本可在本页继续编辑。
- **返回原工程**恢复原工程对象、撤销与重做、选区、位置、练习倍率和片段关联。步进录入与追溯录音不会跨工程带回。
- **本页恢复副本**保留上一次退出的工作副本，包括本机已有的资源引用和导入 MIDI 原件。超过快照大小上限时仍可在本页恢复。最近一次冲突的双方版本另按共享范围保留。仅存于内存，可以主动清除，刷新或关闭页面后失效。
- **转为本地副本**结束同步，并把当前内容作为独立本地工程继续编辑。需要长期保留时，请保存本地版本、导出工程 JSON 或导出快照。

## 个人文件夹

1. 选中当前工程，选择自己信任的同步文件夹。可在用户已有的本地同步盘中使用。应用不登录第三方服务，不附带云服务客户端。
2. 选择**新建同步副本**，或从文件夹中选中已有的工程。仅检查顶层中符合本应用命名规则的快照，目录名称和其他文件内容不会被发送给合作者。
3. 页面可见时每 10 秒检查新版本，编辑后约 1.5 秒另存快照。支持暂停与手动同步。浏览器未提供目录选择能力时，可导出并导入 `.kmsync.json` 完整快照。直接打开快照会先显示概要，确认后打开独立副本。
4. 每个新版本都写入一个带随机标识的新文件。并发写入形成两个版本，按共同祖先对比并合并不同修改。若两人修改同一个数值，需逐项选择。恢复历史版本时先保存当前修改，再将所选版本另存为新版。若保存失败，当前修改留在编辑器中，可处理目录权限或可用空间后重试。应用没有自动删除旧文件的策略，长期使用时请留意容量。
5. 断开后页面不再持有目录句柄。浏览器曾保存的站点级目录授权需在站点设置中另行撤销。目录同步依赖本机同步盘把新文件传给另一台设备。

## 双人合编

**同机合编**适合同一浏览器、同源页面和同一存储分区的两个窗口。创建者选择工程并生成配对码，加入者输入配对码。核对双方显示的匹配码，各自确认后才会传输工程。等待确认的邀请三分钟后过期。每次只匹配一位合作者。配对码是本次房间的访问凭据，请勿公开。

**手动直连**使用 WebRTC 有序数据通道。创建者先把邀请交给加入者，加入者手动交回应答，创建者再粘贴应答。连接信息包含本地网络候选地址。两端仍需单独核对匹配码和确认。没有信令服务器或外部 STUN / TURN 服务器，通常需要同一网络，受浏览器权限、防火墙和网络隔离影响。不要把邀请、应答或配对码交给不可信的人。

**直连无法建立时**，浏览器可能没有提供可交换的本地候选地址，也可能已经交换地址但网络连通性检查失败。应用会在面板里说明原因，不会自动换用中继服务或请求摄像头、麦克风权限。若两端在同一浏览器，可点**改用同机合编**，重新选择副本、输入新配对码并分别确认。跨设备可改用个人同步目录或交换快照。

双方确认后，若浏览器报告[连接暂时中断](https://www.w3.org/TR/webrtc/#dom-rtcicetransportstate-disconnected)，页面保留本地编辑，等待原连接自行恢复，最长 20 秒。恢复后再同步积压的编辑。连接失败、关闭或等待超时会结束共享，已打开的副本可继续编辑。历史导航从浏览器缓存恢复页面时也只保留独立副本。重新连接需要新邀请和双方确认。

收到修改时，若当前正在播放、录制、按键、拖动或使用其他编辑面板，修改会先排队。会话创建者在冲突时选择保留的内容，加入者的版本在此期间保留。可以在比较界面导出双方的快照。传输失败或版本差异超过可保留的历史时停止连接，可先导出快照再重新配对。

导入的不同音轨可能共用一个 MIDI 端口、组和通道。若双方在完全相同的拍位分别新增同一控制器的单个绝对值，数值相同只留一点，数值不同需选择。导入时已有顺序的消息、连续指令、音色与参数选择和相对增减保留原有次序。若一方把控制点移轨、另一方在原轨改值，选择原轨编辑会一并放弃移轨。双方把同一点移到两个不同的新轨时需核对整体工程。核对期间继续编辑可能需要重新选择。

## 内容范围

仅同步通过工程解析器验证的乐谱、轨道混音字段、音符、控制器、工程结构与演奏数据。全局效果器、参考音频和文件名、音色库文件与引用、原始 SysEx、内嵌格式 2 序列、未识别的 UMP 扩展包及非调号的原始 SMF 元数据保留在本机。原始工程在整个会话中独立保留。乐谱中的工程名称、轨名和标记文字会共享，分享前请自行确认这些文字。

内置音色的力度预设和直接设置在音轨上的力度曲线会共享。外部音色库专用的预设与标识只在本机保留。旧快照如含此类标识，导入文件时会过滤，原文件保持原样。具名端口使用逻辑编号，名称留在原机。调号只共享两个标准数据字节，原机按同一拍位出现的顺序接回附加字节和路由信息。

单个同步副本上限为 8 MB。以不可变版本、唯一标识、格式校验、包序和大小限制保护数据。格式校验不会替代身份认证。此功能仅适用于互相信任的双方。

## English

Open **Sync & collaborate** from Project or Save. Select a project copy to start. No folder access or partner connection is enabled by default. **My folder** writes each version as a separate snapshot in a chosen directory. Use **Export snapshot** and **Import snapshot** if the browser lacks a directory picker. A restore appends a new version.

**This device** uses a one-time invitation code between two same-origin windows. **Direct link** exchanges a WebRTC invitation and reply manually, with no discovery or relay service. Network candidates can reveal local addresses. Check the matching code and confirm on both sides. Only share invitations with a trusted partner. A direct route may be unavailable on isolated networks.

If Direct link fails, the panel distinguishes missing local candidates from a failed connection attempt. **Use This device** opens the same-browser tab with a fresh consent check. Both windows must confirm again. To work across devices without a direct connection, use your sync folder or portable snapshots.

After both partners confirm, a temporary interruption pauses new edits in transit for up to 20 seconds. If the same connection recovers, pending edits resume. A failed or closed connection, a timeout or a return from the browser’s back-forward cache leaves an open copy private. A new session needs a fresh invitation and both confirmations.

Two tracks can address the same port, group and channel. If each person adds a single absolute control point at the same beat and address, equal values merge and different values need review. Ordered MIDI packets and relative commands keep their sequence. Choosing an edit on the original track discards a competing move. Moving one point to two different destinations calls for a whole-project choice. A new edit during review can require fresh choices.

The session edits a separate copy with its own undo stack. **Return to original** restores the previous score. **Keep as local copy** ends sharing and lets you continue locally. Disconnecting stops this page’s access. Previously granted browser permissions can be removed in site settings. Tab recovery copies vanish on reload or close. Export a snapshot for durable recovery. Snapshots are limited to 8 MB. Audio, bank files, raw device packets, private file references and local browser IDs remain on the original device.

The last working copy in this tab keeps local references and the original MIDI archive even if it grows beyond the snapshot limit. You can clear recovery copies manually. The original practice speed and linked clips return with the original score. Step input and recent MIDI capture stay separate. If saving current edits fails before a folder restore, the editor keeps those edits for a retry.

Built-in velocity presets and per-track curves are shared. External bank presets and identifiers stay local. Opening an older snapshot filters those identifiers without rewriting the file. Named ports share a logical number. The original device retains their labels and any extra key-signature bytes and routing at the same beat and occurrence.

## 维护与回归

原工程、同步工作副本与共享数据分别保存。`SyncUI.beforeLoad()` 在载入其他工程前退出分支，`queueDraft`、`storeDraft` 和 `LocalProjects.draft` 都检查分支，防止副本写入本机原件。普通工程、版本比较和便携包导出都会过滤同步标识。

- `SyncCore.capture` 复用主线 `Project.parse`，保留解析器已验证的音轨组与链接片段、和弦轨和伴奏设置、力度曲线、演奏法、记谱字段和逐音数据。SMF 仅共享时间制，MIDI 2.0 保留数值与分组。新增加的原始文件、资源引用或二进制字段需在 `clean()` 明确过滤，并在 `localize()` 为当前工作副本按需回填。
- 运行 `node --test tests/sync-plus.test.cjs tests/sync-e2e.test.cjs tests/sync-recovery.test.cjs`。Node 端验证同步协议、撤销、冲突、目录分支和连接状态，网络端点使用模拟对象。
- 手动直连等候浏览器报告[候选收集完成](https://www.w3.org/TR/webrtc/#dom-rtcicegatheringstate-complete)，再一次性交换本地描述。候选计数只说明收集结果，无法证明地址可达。
- `tests/workflow.html?syncRecovery` 使用两个同源编辑器验证导入 SMF 共享端口、冲突期间的修改、返回原工程、恢复和重新导出。页面生命周期事件为模拟，目录写入失败由内存对象触发。可附加 `&en`。
- `tests/workflow.html?syncPlus` 在两个独立同源编辑器中运行真实 BroadcastChannel。目录接口为内存对象。
- `tests/workflow.html?syncE2E` 使用两个同源编辑器。先用同一个内存目录验证自动订阅、同时写入、合并、暂停、三步撤销重做与授权撤回，再运行浏览器原生 WebRTC。测试只将目录轮询间隔从 10 秒缩短至 240 毫秒，其余处理与产品相同。保持页面可见，避免后台节流。直连不成功时严格模式报告失败。
- `?syncE2E&directOnly` 跳过目录测试。`?syncE2E&fallback` 在浏览器拒绝直连且界面提供替代入口时，显式切换到同机合编，重新授权并验证 BroadcastChannel。此时报告会标明 WebRTC 未连通。可附加 `&en` 运行英文界面。诊断只输出状态枚举和计数，不记录地址、邀请、应答或配对码。测试不使用真实用户工程、音频文件、系统目录或剪贴板。
- 独立对照可打开 [浏览器回环检查](../tests/rtc-loopback.html)。该页不加载编辑器或工程，仅在本页的两个原生端点间交换测试文本。检查进行时和结束时会分别显示计数，部分浏览器会清理已失败的候选组合。回环未连通时，先在同一浏览器用同机合编核对编辑与冲突处理。即使本机回环成功，跨设备也需要另行确认网络连通性。
