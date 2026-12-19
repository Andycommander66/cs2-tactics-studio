# 跨平台使用

以 [Agent Skills 规范](https://agentskills.io/specification) 的 name 和 description 为共同入口。保留 UTF-8、相对路径与小写目录名。技能运行时以实际 SKILL.md 所在目录为根，项目资料和输出用绝对路径或显式项目根，勿把用户数据写入技能目录。

## 导出

在已取得的技能目录执行。Python 3.10+，Windows 可把 python 换为 py -3，macOS/Linux 可用 python3。路径含空格时加双引号。选择一个目标，避免同一工作区重复发现同名技能。

```text
python scripts/export.py agents "项目目录"
python scripts/export.py folder "指定的 skills 父目录"
python scripts/export.py text "导出目录"
```

| 参数 | 项目相对目标 | 适用方式 |
| --- | --- | --- |
| agents 或 codex | .agents/skills/cs2-matchboards | Agent Skills 通用路径、Codex |
| claude | .claude/skills/cs2-matchboards | Claude Code |
| copilot | .github/skills/cs2-matchboards | GitHub Copilot、VS Code |
| gemini | .gemini/skills/cs2-matchboards | Gemini CLI |
| cursor | .cursor/skills/cs2-matchboards | Cursor |
| windsurf | .windsurf/skills/cs2-matchboards | Windsurf |
| opencode | .opencode/skills/cs2-matchboards | OpenCode |
| folder | cs2-matchboards | 其他可指定技能目录的宿主 |
| text | cs2-matchboards.md | 合并主指令和参考文档，用于纯聊天、项目规则或知识库 |

这些参数只生成文件。以宿主当前版本的发现路径、权限、上下文长度和入口为准。参考 [VS Code](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference)、[Claude](https://code.claude.com/docs/en/skills)、[Gemini](https://geminicli.com/docs/cli/skills/)、[OpenCode](https://opencode.ai/docs/skills/)、[Cursor](https://cursor.com/docs/context/skills) 和 [Windsurf](https://docs.windsurf.com/windsurf/cascade/skills) 的当版说明。未覆盖的宿主用 folder 指定目录或 text。只支持规则文件的客户端将合并文本作为按需上下文，保留原有 AGENTS.md、CLAUDE.md、GEMINI.md 和项目规则。导出器拒绝覆盖已有目标。

没有脚本环境时手动复制完整目录，或把 SKILL.md 和 references 内文件按需作为附件。仅支持短提示时先提供主指令，再按当前环节补充参考文件。没有联网、文件、执行、浏览器、游戏或发布能力时，分别记录未完成项。不要声称已执行未运行的工具。导出后用一次只读任务确认宿主实际加载，避免把文件复制成功等同于运行成功。
