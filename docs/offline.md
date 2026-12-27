# 离线工作台 · Offline studio

## 使用与更新

首次联网打开时，工作台会在页面载入后准备界面和曲目目录，同时复用启动时已读取的 TimGM 和当前曲目。KeyMidi Ensemble 按工程需要载入。要带走整套曲库，请打开工程菜单里的**离线使用…**，选择下载或继续下载。下载期间可以关闭面板，请保持页面打开。重新联网或切回页面不会启动整套下载。

出发前打开离线面板核对本机状态。当前版本的数据部分包含 27 首工程、曲目目录、TimGM 和 KeyMidi Ensemble，共 30 项。就绪状态还要核对界面脚本、样式、图标和许可文件。浏览器或系统可能清理缓存，下次联网可以重新补齐。

检测到新版时，先保存工程，再关闭同一工作台的所有标签页和安装窗口，重新打开即可。更新沿用浏览器的[等待与激活流程](https://web.dev/articles/service-worker-lifecycle#waiting)。工作台不会强制刷新。安装按钮取决于浏览器是否提供[安装提示](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event)，也可以使用浏览器自身的安装或添加到主屏幕功能。

还有工程正在编辑或录制时，可以在新标签页[打开最新版](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-call)试听《唐璜》。普通入口优先打开已安装的版本。最新版入口先联网检查页面，按本版文件摘要读取乐谱和音色，避免同名旧编配和新音色混用。自 v3.1.1 起，已激活的离线包也能在断网时接住这个入口。两个窗口共享本机草稿，建议先保存原工程，在新页只试听。

安装更新时，已备齐旧版曲库、目录和 TimGM 的设备会补齐新增曲目和 KeyMidi Ensemble。部分下载的设备只更新已保存的文件和目录。地址只变更版本号且内容一致时会复用缓存。启用新版后请再次核对离线状态。

公共缓存只收录当前发布清单中的静态文件。个人工程、本机版本、草稿、自定义音色和参考音频仍由编辑器管理。离线包不会备份这些内容。重要工程请另外导出，并保留原始素材。直接打开生成的单文件 HTML 也能使用内嵌的两套音色和曲库，无需注册服务工作线程。

## Use and updates

The first online visit saves the interface and catalog and reuses the SoundFont and score loaded for playback. Open **Use offline…** in the project menu and choose **Download** or **Continue download** for the complete library. You can close the panel while keeping the page open. Reconnecting or returning to the tab leaves the choice to you.

Open the panel and check for **Ready** before going offline. The data counter covers 30 items including the catalog, 27 scores, TimGM and KeyMidi Ensemble. Readiness also requires all interface files. Browsers may evict cached data. Reconnect and prepare the pack again if needed.

To finish an update, save your work and close every tab and installed window of the studio, then reopen it. Updates never force a reload. Browser installation prompts vary by platform. The self-contained HTML edition works from disk without registering a service worker.

While recording or editing, you can [preview the latest version](https://herbit2004.github.io/KeyMidi-SF2/latest.html?demo=don-juan-call) in a new tab. The regular URL opens the installed version first. The preview checks online first and looks up scores and banks by their release hashes. Activated offline packs from v3.1.1 onward also handle this link offline. Both tabs share local draft storage. Save your work before editing another project.

Updates add new scores and KeyMidi Ensemble to previously complete libraries. Partial installations refresh the catalog and files already saved. Identical files can be reused across version changes. Check readiness again after the update.

Public offline files are separate from projects, draft recovery, locally stored versions, custom SoundFonts and reference audio. Export important projects and keep the original media.

## 构建与发布

在项目根目录执行下列命令。版本号采用本次实际发布值。

    python3 tools/version.py 3.1.1
    python3 tools/build.py
    python3 tools/pwa.py --check
    node --test tests/offline*.test.cjs

- version.py 更新首页版本及脚本查询参数。它和 build.py 都会重建 js/offline-assets.js，并从 index.html 同步生成 latest.html。其余开发过程可以单独运行 python3 tools/pwa.py。发布检查会逐字节比较两个入口。
- 首页、脚本、样式、曲目、静态图标或许可文件有任何改动，都要重新生成清单并随版本一起发布。站点需要提供 sw.js、manifest.webmanifest、清单和相关文件。请保留原始字节，避免部署时自动改写 HTML 或 JS。
- 根路径和项目子目录均可部署。使用 HTTPS 或本机回环地址。工作线程按[当前项目目录注册](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)，安装应用的 id、scope 和 start_url 都使用相对路径。
- 清单依据首页引用与 songs/index.json 构建，不扫描整个仓库。每个静态资源按实际字节数和 SHA-256 校验。缓存名包含完整项目路径，键包含内容摘要。版本变化时可复用未变化的文件。旧资源仅在新版激活后清理。
- 云端目录继续联网检查更新。手动刷新曲库会优先读取在线数据，断网时使用已核验版本。独立新增的曲目需重新生成并发布清单后才会进入完整离线包。
- node tools/icons.cjs 仅在原始 K 形标识变化时使用。它直接栅格化 assets/keymidi.svg 的四条路径，生成 180、192、512 像素图标和一枚保留[可遮罩安全边距](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/icons)的图标。无需在线生成服务。
- build.py 另行产出 local/KeyMidi-SF2.html，包含完整音色、曲库和许可，移除联网安装链接。

## 接口与检查

| 方法 | 结果 |
|---|---|
| Offline.status() | 冻结的当前状态 |
| Offline.subscribe(fn) | 立即发送状态，返回取消订阅函数 |
| Offline.prepare() | 下载缺项，重复调用合并到同一个 Promise，返回最新状态 |
| Offline.check() | 检查服务工作线程版本并刷新状态，返回 Promise |
| Offline.install() | 仅在用户点击时调用，返回是否接受安装的 Promise |

状态包含 supported、bundled、online、version、waiting、installable、phase、ready、done、total、bytes、size 和 error。waiting 是等待中的版本号或空串。phase 可能为 unsupported、bundled、idle、installing、partial、preparing、ready、error。error 为空串或 network、offline、registration、storage、integrity。检查更新失败时，已安装离线包仍可能 ready。bytes 和 size 只统计数据文件，不包括界面。

真实浏览器检查使用以下专用服务。它仅绑定 127.0.0.1 的随机端口，限制在 /keymidi-offline-qa/。每次重测请重启服务并打开它打印的新地址。

    python3 tools/offline_qa.py

点击「执行离线检查」。测试统计冷启动资源、重复下载、安装作用域和版本查询，并核对现有草稿保持不变。随后专用服务器对应用资源返回 HTTP 503，测试重新打开英文深链接、加载 TimGM 与 KeyMidi Ensemble、断网直达马勒终章、比对发布目录、逐首解析、恢复测试草稿并验证速度和音高。结束后仅注销这个端口下的测试注册和公共缓存。断网、错误目录页、文件回收、版本参数变化和损坏的更新包由 Node 另行模拟。测试不操作系统安装窗口，也不验证系统回收缓存后的保留时长。
