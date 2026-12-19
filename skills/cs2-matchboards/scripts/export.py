"""Export one project skill, or a self-contained instruction file. No network."""
import argparse
from pathlib import Path
import shutil

NAME = 'cs2-matchboards'
ROOT = Path(__file__).resolve().parents[1]
PATHS = dict(codex='.agents', agents='.agents', claude='.claude',
             copilot='.github', gemini='.gemini', cursor='.cursor',
             windsurf='.windsurf', opencode='.opencode')

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('target', choices=[*PATHS, 'folder', 'text'])
    p.add_argument('destination', type=Path, help='Project root, or output directory for folder/text')
    a = p.parse_args()
    parent = a.destination.expanduser().resolve()
    dest = parent / PATHS[a.target] / 'skills' if a.target in PATHS else parent
    if dest.resolve() != dest or ROOT == dest or ROOT in dest.parents:
        p.error('Choose an output directory outside the source without nested symlinks')
    dest.mkdir(parents=True, exist_ok=True)
    out = dest / (NAME + '.md' if a.target == 'text' else NAME)
    if out.exists() or out.is_symlink():
        p.error('Destination exists. Choose a new directory.')
    refs = sorted((ROOT/'references').glob('*.md'))
    if a.target == 'text':
        contents = (ROOT/'SKILL.md').read_text(encoding='utf-8').split('---',2)[-1]
        with out.open('x', encoding='utf-8') as f:
            f.write('这是纯文本模式。引用的规范见下文。没有工具时只列核验结果和待办，不得声称已经执行脚本或上传。\n')
            f.write(contents)
            for ref in refs:
                f.write('\n\n## '+ref.name+'\n\n'+ref.read_text(encoding='utf-8'))
    else:
        out.mkdir()
        files = [ROOT/'SKILL.md', *refs, *sorted((ROOT/'scripts').glob('*.py'))]
        if a.target in ('codex','agents','folder') and (ROOT/'agents/openai.yaml').exists():
            files.append(ROOT/'agents/openai.yaml')
            files.append(ROOT/'assets/icon.svg')
        for src in files:
            if src.resolve() != src:
                p.error('Unexpected symlink')
            dst = out/src.relative_to(ROOT)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src,dst)
    print(out)

if __name__ == '__main__':
    main()
