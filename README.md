# 逐分英语 · 河南专升本公共英语

内置 4,000 个单词、386 个词组、错词本和专升本题型训练。新词先看读音、释义和用法，再做英选中、中选英、语境应用三道四选一。点「不认识」或选错就换词，通过 5 个不同词条后从中选英开始回炉。单词和词组都无需拼写。两个版本的进度相互独立。

在「词汇训练 → 背词设置」中设置每天自动安排的新词上限，范围为 0 到 200。优先处理回炉和高风险到期词，复习积压时减少新词。首次通过进入待复习，只有跨天、不同语境反复通过才有机会标记为已掌握，之后仍会抽查。

每学完 100 个不同单词的首轮尝试就安排 4 篇阅读。首轮选错或点「不认识」也计一次，回炉和词组不占百词名额。完整版通过本地模型生成，单文件版从内置的 8 篇文章中按词汇重合度选出 4 篇。

[背词方法和开源项目对照表](english-hub/RESEARCH.md) · [操作、题库来源与数据说明](english-hub/README.md) · [离线版说明](english-hub-lite/guide.txt)

## 在本机运行

### 完整版

在 Windows 电脑上安装 Python 3.14。在仓库根目录打开 PowerShell，执行下面三行。

```powershell
Set-Location english-hub
python -m pip install -r requirements.txt
python -X utf8 launcher.py
```

下次可双击 `english-hub/启动逐分英语.cmd`，打开 [词汇训练](http://127.0.0.1:8791/#words)。关闭网页后本机服务仍在运行。等正在批改的任务结束，双击同目录的停止脚本即可退出。更新代码后需要重启服务、刷新页面。

### 单文件离线版

在仓库根目录运行 `python -X utf8 english-hub-lite/build.py`，再双击 `english-hub-lite/dist/逐分英语 0.5 轻量版.html`。构建只用标准库，使用成品无需安装 Python、启动服务器或登录。浏览器禁止本地保存时，页面会提示临时模式。

## 可选的本地模型和 Codex

背词、五词回炉和动态复习可以独立运行。完整版的作文估分、百词阅读生成和补充例句使用本地模型。在 `english-hub` 目录下执行下面两条命令联网下载推理程序和约 2.5 GB 的模型。

```powershell
python -X utf8 setup_engine.py
python -X utf8 download_model.py
```

下载后重启网站，在词卡答题后的「更多例句与助记」中发起一次请求。模型按需启动，先尝试 Vulkan，再尝试 CPU，空闲约 5 分钟后释放。要单独检查引擎，可在同一目录运行 `python -X utf8 -c "import engine; engine.start(); print(engine.request('/health')); engine.stop()"`。

Codex 联网复盘需要本机已登录的 Codex CLI，将消耗额度。没有明确设置时默认关闭。启用前请阅读[数据范围](english-hub/README.md#数据与-codex)。在「Codex 复盘」中开启自动发送后，待处理任务也会运行。逐题作答明细和反馈留在本机，复盘使用错词、出错环节次数、回炉通过次数等摘要。轻量版没有联网分析。

## 数据备份和恢复

| 版本 | 保存位置 | 如何备份 | 如何恢复 |
| --- | --- | --- | --- |
| 完整版 | `english-hub/data/study.sqlite` | 在「学习历史」下载数据库 ZIP，可在服务运行时使用 | 先停止服务，保留原数据目录，再把备份中的数据库放到空的数据目录。旧的 WAL、SHM 文件不能混用。模型文件另行保留 |
| 轻量版 | 当前浏览器的 IndexedDB | 在「数据与设置」下载 JSON，换电脑或移动文件前先备份 | 用同页的「导入备份」恢复。会替换当前浏览器的进度，请提前备份 |

升级时保留已学和百词阅读进度、历史记录及上一版已核实的回炉计数。更早版本无法确定间隔时从还差 5 个重新计数。旧版中途暂停的题目归档，切换至新题型后重新开始该词。新版从实际跨天表现积累掌握证据。备份包含私人学习记录，请勿上传到 GitHub。

## 常见故障

| 现象 | 处理 |
| --- | --- |
| 打不开网站或提示词卡进度变化 | 关闭重复标签页。先停止旧服务，再运行启动脚本，查看 `data/server.log` 以及本机 8791 端口是否被占用 |
| 本组超过 10 个或错词暂时没出现 | 每组起始最多 10 个。为凑足 5 个不同的完整通过记录，系统会补入其他词条。多个错词同时到期会穿插普通词 |
| 词卡发音没有声音 | 检查系统是否安装英语语音，并点一次「发音」。完整版还可使用本机 Windows 语音。音标按美式读音整理，存在多音词差异 |
| 本地模型未就绪 | 检查 `runtime/llama-server.exe` 和 `data/*.gguf`，确认下载完整并重启。内存不足时先关闭其他大程序 |
| 轻量版看不到旧进度 | 用原浏览器配置和原文件路径打开，检查是否为临时模式，必要时恢复 JSON |
| 复盘未运行 | 检查发送开关和 CLI 登录。离线、未授权或额度不足时可以继续本地练习 |

## 结构与后续开发

- `english-hub/content/` 存放内置词库、题库和 ECDICT 许可。构建和运行都直接读取已提交的词表。
- `english-hub/static/recall.js` 管理新词展示与双向选择、语境题，`retry.js` 决定队首、剩余间隔与新旧词配比，`wordkit.js` 管理词本。
- `english-hub/memory_rules.py` 计算单词强度与复习间隔，`english-hub/store.py` 在 SQLite 事务中校验步骤、更新队列并记录作答，`sync.py` 汇总本地复盘指标。服务器只监听本机。
- `english-hub-lite/` 复用同一套页面。修改调度时同时维护 `words.js`、备份校验和旧版迁移，构建产物无需提交。

重大修改前从当前主分支新建功能分支。每完成一个可运行模块提交一次，说明新增、修改、验证结果和尚待解决的问题。提交前检查 `git diff --cached --name-only`。根目录按源码范围跟踪，学习库、配置密钥、分数、原始材料、导出、模型、日志和测试产物均留在本机。

在根目录执行以下检查。浏览器测试需要 Node.js、Playwright 和本机 Chrome。首次运行浏览器检查前可以执行 `npm install --prefix .work_vocab playwright`。测试服务使用独立目录与 8792 端口。两组网站测试需依次运行。

```powershell
python -X utf8 english-hub-lite/build.py
node english-hub/tests/adaptive.mjs
python -X utf8 english-hub/tests/retry.py
python -X utf8 english-hub/tests/check.py
python -X utf8 english-hub/tests/web.py vocab
python -X utf8 english-hub/tests/web.py
Push-Location english-hub-lite
node tests.mjs
Pop-Location
```

后续优先补充歧义词和高频搭配的自编例句，继续用两版浏览器测试检查重开、同时到期、重复错题、词组和组尾补位。新增复习算法须保持五词回炉的最高优先级。
