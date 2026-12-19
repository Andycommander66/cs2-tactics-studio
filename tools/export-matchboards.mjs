// Export only the public, reviewable sources. No credentials or network required.
import { readFile } from 'node:fs/promises';
const root = new URL('../.agents/skills/cs2-matchboards/', import.meta.url);
const files = ['SKILL.md', 'references/evidence.md', 'references/quality.md',
  'references/delivery.md', 'references/portability.md', 'scripts/audit.py',
  'scripts/export.py', 'agents/openai.yaml', 'assets/icon.svg'];
const title = 'CS2 五人战术库 · Skill 源文件';
let content = `---
title: ${title}
tags:
  - cs2
  - skills
comments: false
---

# ${title}

按职业录像制作五人战术板，逐项核对实投、补枪、分路和公网渲染。

[查看全部源文件的纯文本版](/assets/notes-raw/cs2-matchboards.txt)

## 安装

新建目录 \`cs2-matchboards\`，将下方九个代码块按标题保存到对应路径，保留子目录。使用支持 Agent Skills 的工具时，把目录放入项目的 \`.agents/skills/\` 或对应平台的技能目录。纯文本平台可直接使用入口和四份参考说明。

## 验收

在技能目录运行 \`python3 scripts/audit.py boards --v3\` 检查四图覆盖。需要实机截图时追加 \`--require-images\`。结构通过后仍需人工检查实机画面与路径。
`;
for (const file of files) {
  const source = await readFile(new URL(file, root), 'utf8');
  const fence = '`'.repeat(1 + Math.max(3, ...(source.match(/`+/g) ?? []).map(s => s.length)));
  content += '\n## ' + file + '\n\n' + fence + '\n' + source.trimEnd() + '\n' + fence + '\n';
}
process.stdout.write(JSON.stringify({title, content}));
