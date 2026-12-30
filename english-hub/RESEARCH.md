# 河南专升本英语 · 背词机制选型

开发前核对了三个项目的仓库、许可和使用说明。只借鉴训练思路，调度逻辑在本项目内实现，无需下载这些软件或上传学习记录。

| 项目与资料 | 核心机制 | 复习调度 | 答错后 | 采用的做法 | 许可证 |
| --- | --- | --- | --- | --- | --- |
| [Anki](https://github.com/ankitects/anki) · [牌组选项](https://docs.ankiweb.net/deck-options.html) | 先回忆后翻面，按记忆程度评分 | 学习和重学分步骤，可用 FSRS，支持调整新卡与复习卡的出题顺序 | Again 让学习卡回到第一步，已学卡可进入重学 | 先遮住答案，把短期重学与跨日复习分开 | [AGPL-3.0-or-later](https://github.com/ankitects/anki/blob/main/LICENSE) |
| [AnkiDroid](https://github.com/ankidroid/Anki-Android) · [操作手册](https://docs.ankidroid.org/manual.html) | 移动端先答后看，可筛选卡片集中练习 | 与 Anki 共享调度体系，按到期日组织复习，支持 FSRS | Again 触发重新学习，可用筛选牌组集中处理薄弱卡 | 单词状态随答随存，分段练习后能接着做 | [主应用 GPL-3.0，后端部分 AGPL-3.0，API LGPL-3.0](https://github.com/ankidroid/Anki-Android#license) |
| [Py-FSRS](https://github.com/open-spaced-repetition/py-fsrs) · [调度与复习日志](https://github.com/open-spaced-repetition/py-fsrs#usage) | 将每次评价记录在 ReviewLog，跟踪难度、稳定性和可提取性 | 结合目标记忆率和对遗忘的估计确定下次日期，支持自定义学习和重学步骤 | 复习时给 Again 可以进入重学，更新卡片状态 | 保留错误发生环节和次数，答对后逐步延长复习间隔 | [MIT](https://github.com/open-spaced-repetition/py-fsrs/blob/main/LICENSE) |

## 这次改版参考的产品和实现

| 公开资料 | 能核实的做法 | 在本项目中的取舍 |
| --- | --- | --- |
| [扇贝单词英语版 · 开发者介绍](https://apps.apple.com/cn/app/id698013609) | 把单词和阅读语境、考试任务结合，对难词重复巩固 | 先用考频、常见搭配和短句建立印象，再用双向选择和句中辨析。第一次结束学习尝试即计入百词阅读，复习等级另算 |
| [墨墨背单词 · 每日学习量](https://memodocs.maimemo.com/docs/PulqwOB1xi5jV0kb8Y1cPE7ZnKc) · [新词量与复习负担](https://memodocs.maimemo.com/docs/TXhHwrM8Ei5QKjk562mcq8uInef) · [反馈](https://memodocs.maimemo.com/docs/Ok6YwF2X7iJZvvkCunjcmWwLnzb/) | 复习在新学之前，结合遗忘程度、当日负担和用户反馈 | 用户可以设新词上限，积压时降低当天实际配额。熟悉度对间隔做小幅调整，不能代替测试 |
| [Anki 调度选项](https://docs.ankiweb.net/deck-options.html) · [Py-FSRS 实现](https://github.com/open-spaced-repetition/py-fsrs) | 区分学习、复习、重学，保存每次作答和间隔依据 | 短期回炉单独排队，长期按单词计算。先保留可解释的分数和间隔记录，积累样本后再分组评估 |

两款商业产品的资料只说明公开可见的功能。本项目自行设计界面、分数和间隔，未复制其实现，也没有接入 FSRS 模型。

## 为什么这样安排

1. **缩短一次学习。** 对反复抄写耗时、隔日忘义的学习者，让新词先有印象，再做英选中、中选英和语境题。回炉先给中文，尝试在看到四个选项前想出英文。这样能检查是否真的能提取词义，保留时间给翻译和作文。
2. **专门检查放进句子就认不出的词。** 把双向选义正确、语境失败单列出来，优先回看固定搭配。短句用于练习，只有原有词频和词组数据标注真题出处。拼写不参与训练及评分。
3. **先完成五词回炉。** 每个错词独立记录随后完成的不同词条。中途失败不算完成，回炉再错排队重来。两次回炉之间至少穿插一次普通词条的完整通过。设置和复习日期都不能提前取出错词。
4. **用跨天表现调节频率。** 一次全对仅进入待复习。根据不同日期的实际表现、题目反应时间、错次和自评调整复习日。掌握后仍抽查，失误立即降级。避免把当天短时记忆或单次点选当成长期记住。
5. **用记录验证间隔。** 逐词保留题型、反应时间、误选对象、距离上次练习的时长和下次计划。复盘先按实际间隔统计正确率，再比较常犯错的词和个人易混对。样本不足时保留初始规则，不承诺已找到了个人最佳间隔。
