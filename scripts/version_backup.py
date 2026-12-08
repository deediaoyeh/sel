#!/usr/bin/env python3
"""
SEL 每天正向小扭蛋 — 版本編號與資料備份工具
用法：
  python3 scripts/version_backup.py backup --note "修改前備份"
  python3 scripts/version_backup.py release --bump patch --note "修正題庫匯入"
"""
import argparse
import datetime
import pathlib
import re
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKUP_DIR = ROOT / "backups"
VERSION_FILE = ROOT / "VERSION"
HISTORY_FILE = ROOT / "VERSION_HISTORY.md"
INDEX_FILE = ROOT / "index.html"

EXCLUDE_DIRS = {"backups", ".git", "node_modules", "__pycache__"}


def read_version() -> str:
    if VERSION_FILE.exists():
        return VERSION_FILE.read_text(encoding="utf-8").strip()
    return "v1.0.0"


def bump_version(ver: str, part: str) -> str:
    m = re.match(r"^v?(\d+)\.(\d+)\.(\d+)$", ver)
    if not m:
        raise ValueError(f"無效的版本格式: {ver}")
    major, minor, patch = map(int, m.groups())
    if part == "major":
        major, minor, patch = major + 1, 0, 0
    elif part == "minor":
        minor, patch = minor + 1, 0
    else:
        patch += 1
    return f"v{major}.{minor}.{patch}"


def create_backup(tag: str) -> str:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    zip_name = f"sel-daily-gacha_{tag}_{ts}.zip"
    zip_path = BACKUP_DIR / zip_name

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in ROOT.rglob("*"):
            if any(part in EXCLUDE_DIRS for part in path.parts):
                continue
            if path.is_file():
                zf.write(path, path.relative_to(ROOT))
    return zip_name


def update_index_badge(new_ver: str) -> None:
    if not INDEX_FILE.exists():
        return
    text = INDEX_FILE.read_text(encoding="utf-8")
    updated = re.sub(
        r'(<small id="versionBadge"[^>]*>)v[\d.]+(</small>)',
        rf"\g<1>{new_ver}\g<2>",
        text,
    )
    ver_num = new_ver.lstrip("v")
    updated = re.sub(r'\?v=[\d.]+', f'?v={ver_num}', updated)
    INDEX_FILE.write_text(updated, encoding="utf-8")


def append_history(ver: str, note: str, zip_name: str) -> None:
    today = datetime.date.today().isoformat()
    row = f"| `{ver}` | {today} | {note} | `{zip_name}` |\n"
    if HISTORY_FILE.exists():
        content = HISTORY_FILE.read_text(encoding="utf-8")
        HISTORY_FILE.write_text(content + row, encoding="utf-8")
    else:
        HISTORY_FILE.write_text(
            "# 版本更新紀錄 (Version History)\n\n| 版本號 | 日期 | 變更說明 | 備份檔名 |\n| --- | --- | --- | --- |\n" + row,
            encoding="utf-8",
        )


def main():
    parser = argparse.ArgumentParser(description="SEL 每天正向小扭蛋版本與備份管理")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_bak = sub.add_parser("backup", help="建立專案壓縮備份")
    p_bak.add_argument("--note", default="手動備份", help="備份備註")

    p_rel = sub.add_parser("release", help="更新版本號、寫入紀錄並建立備份")
    p_rel.add_argument("--bump", choices=["patch", "minor", "major"], default="patch")
    p_rel.add_argument("--note", required=True, help="本次版本更新說明")

    args = parser.parse_args()
    cur_ver = read_version()

    if args.cmd == "backup":
        zip_name = create_backup(cur_ver)
        print(f"[備份完成] {zip_name} ({args.note})")
    elif args.cmd == "release":
        new_ver = bump_version(cur_ver, args.bump)
        VERSION_FILE.write_text(new_ver + "\n", encoding="utf-8")
        update_index_badge(new_ver)
        zip_name = create_backup(new_ver)
        append_history(new_ver, args.note, zip_name)
        print(f"[發佈完成] {cur_ver} -> {new_ver} | 備份檔: {zip_name}")


if __name__ == "__main__":
    main()
