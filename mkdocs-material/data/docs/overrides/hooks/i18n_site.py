import hashlib
import re
from pathlib import Path
from mkdocs.plugins import event_priority

RESERVED_CS2_SLUGS = {'index', 'tactics', 'editor', 'api-and-schema'}
_FRONTMATTER_RE = re.compile(r'^---\r?\n([\s\S]*?)\r?\n---')
_HIDDEN_FLAG_RE = re.compile(r'^hidden:\s*(true|yes|1)\s*(?:#.*)?$', re.IGNORECASE | re.MULTILINE)
_CS2_MD_URI_RE = re.compile(r'^(?:en/)?cs2/([a-z0-9-]+)\.md$')
_HIDDEN_CS2_SLUGS: set[str] = set()
_ASSET_VERSIONS: dict[str, str] = {}


def _extract_hidden_cs2_slugs(docs_dir: Path) -> set[str]:
    hidden: set[str] = set()
    cs2_dir = docs_dir / 'cs2'
    if not cs2_dir.is_dir():
        return hidden
    for md_file in cs2_dir.glob('*.md'):
        slug = md_file.stem
        if slug in RESERVED_CS2_SLUGS:
            continue
        try:
            text = md_file.read_text(encoding='utf-8')
        except Exception:
            continue
        fm = _FRONTMATTER_RE.match(text)
        if fm and _HIDDEN_FLAG_RE.search(fm.group(1)):
            hidden.add(slug)
    return hidden


def _prune_hidden_nav(nav_items, hidden_slugs: set[str]):
    if not isinstance(nav_items, list) or not hidden_slugs:
        return nav_items
    pruned = []
    for item in nav_items:
        if isinstance(item, str):
            m = _CS2_MD_URI_RE.match(item.replace('\\', '/'))
            if m and m.group(1) in hidden_slugs:
                continue
            pruned.append(item)
        elif isinstance(item, dict):
            new_dict = {}
            for k, v in item.items():
                if isinstance(v, str):
                    m = _CS2_MD_URI_RE.match(v.replace('\\', '/'))
                    if m and m.group(1) in hidden_slugs:
                        continue
                    new_dict[k] = v
                elif isinstance(v, list):
                    sub = _prune_hidden_nav(v, hidden_slugs)
                    if sub:
                        new_dict[k] = sub
                else:
                    new_dict[k] = v
            if new_dict:
                pruned.append(new_dict)
        else:
            pruned.append(item)
    return pruned


@event_priority(100)
def on_config(config):
    global _HIDDEN_CS2_SLUGS
    docs_dir = Path(config['docs_dir'])
    _ASSET_VERSIONS.clear()
    for name in ('javascripts/cs2-motion.js', 'javascripts/cs2-home.js', 'javascripts/cs2-tactics-embed.js', 'stylesheets/cs2-site-theme.css', 'stylesheets/cs2-home.css', 'stylesheets/studio-shell.css', 'apps/cs2-tactics/diorama.js'):
        asset = docs_dir / name
        if asset.is_file():
            _ASSET_VERSIONS[name] = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
    _HIDDEN_CS2_SLUGS = _extract_hidden_cs2_slugs(docs_dir)
    if _HIDDEN_CS2_SLUGS and config.get('nav'):
        config['nav'] = _prune_hidden_nav(config['nav'], _HIDDEN_CS2_SLUGS)
    return config


@event_priority(100)
def on_files(files, config):
    global _HIDDEN_CS2_SLUGS
    docs_dir = Path(config['docs_dir'])
    _HIDDEN_CS2_SLUGS = _extract_hidden_cs2_slugs(docs_dir)
    if not _HIDDEN_CS2_SLUGS:
        return files
    for f in list(files):
        norm_uri = (getattr(f, 'src_uri', '') or '').replace('\\', '/')
        m = _CS2_MD_URI_RE.match(norm_uri)
        if m and m.group(1) in _HIDDEN_CS2_SLUGS:
            files.remove(f)
    return files


def _strip_hidden_hub_cards(html: str, hidden_slugs: set[str]) -> str:
    out = html
    for slug in hidden_slugs:
        card_re = re.compile(
            rf'<a\b[^>]*class="[^"]*\bcs2-map-card\b[^"]*"[^>]*href="{re.escape(slug)}/"[\s\S]*?</a>\s*',
            re.IGNORECASE,
        )
        out = card_re.sub('', out)
    return out

TAG_SECTION_RE = re.compile(
    r'(<h2 id="tag:([^"]+)">[\s\S]*?</h2>\s*<ul>)([\s\S]*?)(</ul>)',
    re.MULTILINE,
)
LI_RE = re.compile(r'<li\b[^>]*>[\s\S]*?</li>')
HREF_RE = re.compile(r'href="([^"]+)"')

TAB_ZH_TO_EN = {
    '主页': ('Home', '/en/'),
    '标签': ('Tags', '/en/tag/'),
    'CS2': ('CS2', '/en/cs2/'),
    '数据与API': ('API & Schema', '/en/api/'),
}

NAV_ZH_TO_EN = {
    '主页': ('Home', '/en/'),
    '标签': ('Tags', '/en/tag/'),
    'CS2': ('CS2', '/en/cs2/'),
    'CS2 战术中心': ('CS2 Hub', '/en/cs2/'),
    '全视口战术工作台': ('Workbench', '/en/cs2/tactics/'),
    '战术笔记编辑器': ('Notes Studio', '/en/cs2/editor/'),
    'Dust2战术': ('Dust II Playbook', '/en/cs2/dust2/'),
    'Mirage战术': ('Mirage Playbook', '/en/cs2/mirage/'),
    'Nuke战术': ('Nuke Playbook', '/en/cs2/nuke/'),
    'Inferno战术': ('Inferno Playbook', '/en/cs2/inferno/'),
    'Ancient战术': ('Ancient Playbook', '/en/cs2/ancient/'),
    'Anubis战术': ('Anubis Playbook', '/en/cs2/anubis/'),
    'Train战术': ('Train Playbook', '/en/cs2/train/'),
    'Overpass战术': ('Overpass Playbook', '/en/cs2/overpass/'),
    'Vertigo战术': ('Vertigo Playbook', '/en/cs2/vertigo/'),
    '数据与API': ('API & Schema', '/en/api/'),
    '数据格式与 API 文档': ('API & Schema', '/en/api/'),
    'AI Skill 集成指南': ('AI Skills Integration', '/en/api/skills/'),
}


def _filter_tag_page(html: str, is_en: bool) -> str:
    removed_tag_ids = []

    def replace_section(match: re.Match) -> str:
        head, tag_id, ul_body, tail = match.groups()
        kept_items = []
        for li_m in LI_RE.finditer(ul_body):
            li_html = li_m.group(0)
            href_m = HREF_RE.search(li_html)
            href = href_m.group(1) if href_m else ''
            if is_en:
                # On /en/tag/, English docs resolve with one leading "../" (e.g. "../", "../cs2/dust2/"),
                # whereas Chinese docs start with "../.." (e.g. "../..", "../../cs2/dust2/").
                keep = not href.startswith('../..') and not href.startswith('/cs2/') and href != '..'
            else:
                # On /tag/, English docs point into "../en/..." or "/en/..."
                keep = not re.match(r'^(?:\.\./|/)+en(?:/|$)', href)
            if keep:
                kept_items.append(li_html)
        if not kept_items:
            removed_tag_ids.append(tag_id)
            return ''
        return f"{head}\n    " + "\n    ".join(kept_items) + f"\n  {tail}"

    out = TAG_SECTION_RE.sub(replace_section, html)

    for tag_id in removed_tag_ids:
        toc_item_re = re.compile(
            rf'\s*<li class="md-nav__item">\s*<a href="#tag:{re.escape(tag_id)}"[\s\S]*?</li>',
            re.MULTILINE,
        )
        out = toc_item_re.sub('', out)

    return out


def _normalize_url_path(page_url: str) -> str:
    clean = '/' + (page_url or '').lstrip('/')
    clean = re.sub(r'index\.html$', '', clean)
    if clean != '/' and not clean.endswith('/'):
        clean += '/'
    return clean


def _rewrite_en_tabs(html: str, current_path: str) -> str:
    tabs_re = re.compile(r'(<nav class="md-tabs"[\s\S]*?</nav>)')

    def sub_tabs(m: re.Match) -> str:
        block = m.group(1)
        li_tab_re = re.compile(
            r'<li class="md-tabs__item[^"]*">\s*<a href="([^"]*)" class="md-tabs__link">([\s\S]*?)</a>\s*</li>'
        )

        def sub_li(lm: re.Match) -> str:
            inner_text = re.sub(r'<[^>]+>', '', lm.group(2)).strip()
            mapped = TAB_ZH_TO_EN.get(inner_text)
            if not mapped:
                return lm.group(0)
            label_en, en_href = mapped
            is_active = (
                (en_href == '/en/' and current_path == '/en/')
                or (en_href == '/en/tag/' and current_path == '/en/tag/')
                or (en_href == '/en/cs2/' and current_path.startswith('/en/cs2/'))
                or (en_href == '/en/api/' and current_path.startswith('/en/api/'))
            )
            cls = 'md-tabs__item md-tabs__item--active' if is_active else 'md-tabs__item'
            return (
                f'<li class="{cls}">\n'
                f'      <a href="{en_href}" class="md-tabs__link">\n'
                f'        {label_en}\n'
                f'      </a>\n'
                f'    </li>'
            )

        return li_tab_re.sub(sub_li, block)

    return tabs_re.sub(sub_tabs, html, count=1)


def _rewrite_en_primary_sidebar(html: str, current_path: str) -> str:
    sidebar_re = re.compile(
        r'(<div class="md-sidebar md-sidebar--primary"[\s\S]*?)(<div class="md-sidebar md-sidebar--secondary"|<div class="md-content")'
    )
    m = sidebar_re.search(html)
    if not m:
        return html

    nav = m.group(1)

    # Localize nav title / repository label aria text
    nav = nav.replace('aria-label="导航栏"', 'aria-label="Navigation"')
    nav = nav.replace('title="前往仓库"', 'title="Go to repository"')

    # Localize root logo link
    nav = re.sub(
        r'(<a href=")[^"]*(" title="[^"]*" class="md-nav__button md-logo")',
        r'\1/en/\2',
        nav,
        count=1,
    )

    # Activate nested CS2 (__nav_3) or API (__nav_4) section independently
    active_nested_id = '__nav_3' if current_path.startswith('/en/cs2/') else ('__nav_4' if current_path.startswith('/en/api/') else None)
    if active_nested_id:
        nav = re.sub(
            rf'<li class="md-nav__item\b([^"]*md-nav__item--nested[^"]*)">(?=[\s\S]{{0,500}}?\bid="{active_nested_id}")',
            lambda lm: (
                lm.group(0)
                if ('md-nav__item--active' in lm.group(1) and 'md-nav__item--section' in lm.group(1))
                else f'<li class="md-nav__item md-nav__item--active md-nav__item--section{lm.group(1).replace("md-nav__item--active", "").replace("md-nav__item--section", "")}">'
            ),
            nav,
            count=1,
        )
        nav = re.sub(
            rf'(<input class="[^"]*"\s+type="checkbox"\s+id="{active_nested_id}"[^>]*)(?<!checked)>',
            lambda im: im.group(0) if 'checked' in im.group(1) else f'{im.group(1)} checked>',
            nav,
        )
        nav = re.sub(
            rf'(<nav class="md-nav" data-md-level="1" aria-labelledby="{active_nested_id}_label"\s+aria-expanded=")false(")',
            r'\1true\2',
            nav,
        )

    # Rewrite every sidebar link label, href, and active state cleanly
    link_re = re.compile(
        r'(<li class="([^"]*)">\s*(?:<div class="md-nav__link md-nav__container">\s*)?)?'
        r'<a href="([^"]*)" class="md-nav__link[^"]*">\s*<span class="md-ellipsis">\s*([\s\S]*?)\s*</span>\s*</a>'
    )

    def sub_link(lm: re.Match) -> str:
        prefix = lm.group(1) or ''
        li_cls = lm.group(2)
        old_href = lm.group(3)
        raw_label = lm.group(4).strip()
        mapped = NAV_ZH_TO_EN.get(raw_label)
        if not mapped:
            return lm.group(0)
        en_label, en_href = mapped
        is_current = current_path == en_href
        is_parent_active = (
            (en_href == '/en/cs2/' and current_path.startswith('/en/cs2/'))
            or (en_href == '/en/api/' and current_path.startswith('/en/api/'))
        )
        link_cls = 'md-nav__link md-nav__link--active' if (is_current or is_parent_active) else 'md-nav__link'

        if prefix and li_cls is not None and 'md-nav__item--nested' not in li_cls:
            clean_cls = re.sub(r'\s*md-nav__item--active\b', '', li_cls)
            if is_current:
                clean_cls += ' md-nav__item--active'
            prefix = prefix.replace(f'class="{li_cls}"', f'class="{clean_cls}"', 1)

        return (
            f'{prefix}<a href="{en_href}" class="{link_cls}">\n'
            f'  <span class="md-ellipsis">\n'
            f'    {en_label}\n'
            f'  </span>\n'
            f'</a>'
        )

    nav = link_re.sub(sub_link, nav)

    # Ensure CS2 / API expandable label carries active class when inside its section
    if active_nested_id:
        nav = re.sub(
            rf'<label class="md-nav__link\s*"(\s+for="{active_nested_id}"\s+id="{active_nested_id}_label")',
            r'<label class="md-nav__link md-nav__link--active"\1',
            nav,
        )

    # Localize nested section mobile drawer title for API section
    nav = re.sub(
        r'(<label class="md-nav__title" for="__nav_4">\s*<span class="md-nav__icon md-icon"></span>\s*)数据与API(\s*</label>)',
        r'\1API & Schema\2',
        nav,
    )

    return html[:m.start(1)] + nav + html[m.end(1):]


def _rewrite_en_toc_and_chrome(html: str) -> str:
    # Right secondary TOC heading & aria labels
    html = html.replace('aria-label="目录"', 'aria-label="On this page"')
    html = re.sub(
        r'(<label class="md-nav__title" for="__toc">\s*<span class="md-nav__icon md-icon"></span>\s*)目录(\s*</label>)',
        r'\1On this page\2',
        html,
    )
    # Header search placeholder & aria-label
    html = html.replace('placeholder="搜索"', 'placeholder="Search"')
    html = html.replace('aria-label="搜索"', 'aria-label="Search"')
    html = html.replace('title="搜索"', 'title="Search"')
    return html


def on_post_page(output: str, **kwargs) -> str:
    for name, version in _ASSET_VERSIONS.items():
        output = output.replace(name + '"', f'{name}?v={version}"')
    page = kwargs.get('page')
    url = getattr(page, 'url', '') or ''
    is_en = url == 'en/' or url.startswith('en/')

    if url == 'tag/' or url == 'en/tag/':
        output = _filter_tag_page(output, is_en=is_en)

    if url in ('cs2/', 'en/cs2/') and _HIDDEN_CS2_SLUGS:
        output = _strip_hidden_hub_cards(output, _HIDDEN_CS2_SLUGS)

    if is_en:
        current_path = _normalize_url_path(url)
        output = _rewrite_en_tabs(output, current_path)
        output = _rewrite_en_primary_sidebar(output, current_path)
        output = _rewrite_en_toc_and_chrome(output)

    return output
