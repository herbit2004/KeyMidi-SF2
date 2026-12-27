# 发布新的曲库工程

曲库是 GitHub Pages 上的一份只读目录。常规在线读取只请求目录和用到的乐曲。选择[离线下载](../docs/offline.md)后会额外核对并缓存全曲库。试听、修改、自动草稿、上传音色以及保存个人副本均留在本机。

1. 将有权发布的多轨 KeyMidi JSON 或标准 MIDI 放到此目录。使用英文字母、数字、短横线或下划线的文件名，后缀为 `.json`、`.mid` 或 `.midi`。
2. 在 [index.json](index.json) 的数组中加一条记录。文件路径只填同级文件名。标题、标识和文件名为必填项。使用稳定、不重复的小写字母或数字与连字符组成的 `id`，保留 `library` 和已有的段落链接。别名与曲目标识共享命名空间。
3. 在[来源说明](../THIRD_PARTY.md)记录具体版本、编曲及许可。运行 `node --test tests/catalog.test.cjs`，然后发布数据文件和目录。已打开的网页点「刷新曲库」即可读到新记录。曲库内容不需要额外注册到应用脚本。发布前请运行 `python3 tools/pwa.py` 生成最新的静态资源清单，以 `python3 tools/pwa.py --check` 检查。已下载的离线副本需要联网更新。更新同名文件时，建议同时给文件名加版本号，避免旧缓存与新目录交错。
4. 离线版在运行 `python3 tools/build.py` 时打包一份快照。需要让已经下载过的用户重新取得离线 HTML。

```json
{
  "id": "example",
  "file": "example.mid",
  "title": "新曲",
  "credit": "作者与版本",
  "style": "爵士四重奏",
  "tags": "小号 钢琴",
  "accent": "#7bd4c1",
  "cue": 8,
  "spots": [
    {"id": "example-solo", "title": "小号独奏", "beat": 24, "patch": "0:56", "lane": "bend"}
  ]
}
```

- `cue` 为默认试听位置，`spots` 最多 10 个。时间单位为从 0 起算的四分音符拍，速度与拍号跟随工程。打开整曲从头定位。点段落试听后打开副本，会定位到该处。如果提供段落的 `id`，选中该段后复制链接便可分享该位置。
- `patch` 用 `bank:program`。钢琴双手等声部共用同一个预设时，可加 `channel` 精确指定声部。它与工程 JSON 一致，用 0–15 表示 MIDI 通道 1–16。省略通道时按原顺序选第一个匹配音色。
- `lane` 支持 `bend`、`velocity`、`expression`（CC11）、`volume`（CC7）、`pedal`（CC64）、`soft`（CC67）和 `tempo`。
- 旧链接 `?demo=library` 和首页直接载入随机工程，手动点「曲库」才弹出曲目列表，`?demo=example` 和 `?demo=example-solo` 分别定位到曲目与段落。默认随机启动并避开上一首，可在工程名菜单改成优先恢复草稿。访问曲库和试听不改写草稿。
- 使用内置音色的编曲推荐提供 JSON，以便保留混音台、片段和段落。独立的 MIDI 可直接上架，同样能在浏览器中转为可编辑的工程。
- 已收录编曲的源代码仅用于开发。执行 `node tools/score.cjs ferry rhythm` 可重新生成对应工程。手工上传的 JSON 和 MIDI 无需生成器。
