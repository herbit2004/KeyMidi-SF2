# 打开 RMID 和 KAR

直接打开或拖入 `.rmi`、`.rmid`、`.kar`。扩展名仍为 `.mid` 或 `.midi` 的 RIFF RMID 也可以打开。格式 2 可切换独立序列。按住 Shift 拖入时预览合并选中的轨，格式 2 只合并首个序列，合并不会把另一个文件的原件带进当前工程。

- **播放**用本机 SoundFont。程序只提取 RMID 顶层 `data` 中的标准 MIDI，不加载内嵌 DLS，不执行厂商数据，不打开文件中的路径或网址。原本依赖附带音色的作品听感会有差别。
- **普通导出**生成可编辑的独立 `.mid`，不含外层 RIFF 附件。要取回导入时的完整文件，选导出窗口里的「原件」。RMID 原件统一用 `.rmi`，内容与导入字节一致。标准 MIDI 头的 `.kar` 保留原扩展名，普通导出仍为 `.mid`。
- **保存与分享**时，工程 JSON 和含该 JSON 的便携包会保留本机归档，包括附带块。分享前请确认是否愿意提供原件。实时合编只同步可编辑内容，不发送原件、外层块、其他独立序列或私有文本事件。对方也不会继承本机的原件扩展名。

## 格式边界

[Microsoft 和 IBM 的 RIFF 规范](https://www.mmsp.ece.mcgill.ca/Documents/AudioFormats/WAVE/Docs/riffmci.pdf#page=50)规定 RMID 使用 `data` 承载完整的 MIDI 文件。[Microsoft 的块格式说明](https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-)说明了偶数字节边界和填充规则。[美国国会图书馆的 RMID 条目](https://www.loc.gov/preservation/digital/formats/fdd/fdd000120.shtml)也介绍了内嵌 DLS 等扩展。

此处限一个完整的 RIFF RMID，最大 16 MiB，与原件归档上限一致。最多 65,536 个顶层块，只允许一个 `data`。按小端长度校验每一块的边界和奇数长度填充，不向嵌套块查找 MIDI。拒绝截断、多数据块、声明长度不符或缺少 `MThd` 的输入。普通标准 MIDI 沿用原有大小与原件归档规则。

只接受能通过[标准 MIDI 文件](https://midi.org/standard-midi-files)解析器的 KAR。部分[卡拉 OK 文件](https://www.mixagesoftware.com/en/midikit/help/HTML/karaoke_formats.html)会用 `FF 01` 文本事件承载带时间的内容。文件读取层保留这些事件的类型和原始字节，不会仅凭扩展名把全部文本改写为 `FF 05`。可在[歌词与时间戳](midi-sequences-lyrics.md)中编辑已识别的词句，或明确转换成标准歌词。
