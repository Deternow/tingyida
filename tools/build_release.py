# -*- coding: utf-8 -*-
"""打可分发压缩包（自动读取 manifest 版本号）。

用法：
    python tools\\build_release.py

产物：dist\\听译答-<version>.zip
包内含：extension/、server/、tools/、README、两个 .bat、听译答服务.exe、
       models/vosk、models/en_zh、Argos 模型包；不含 models/qwen、录音、历史与密钥。
"""
import json
import os
import re
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

with open(os.path.join(ROOT, "extension", "manifest.json"), encoding="utf-8") as f:
    VERSION = json.load(f)["version"]

PKG_NAME = f"听译答-{VERSION}"
PKG = os.path.join(DIST, PKG_NAME)
ZIP_PATH = os.path.join(DIST, f"{PKG_NAME}.zip")

SKIP_DIRS = {"__pycache__", "_metadata", ".git", ".venv", "dist", "models", "recordings", "data"}


def ignore(dir_path, names):
    out = set()
    for n in names:
        if n in SKIP_DIRS or n in {".DS_Store", "Thumbs.db"}:
            out.add(n)
        elif n.endswith((".pyc", ".pyo", ".zip", ".bak")) or n.lower().endswith(".wav"):
            out.add(n)
    return out


def main():
    os.makedirs(DIST, exist_ok=True)
    for old in os.listdir(DIST):
        if old.startswith("iTest-") or old.startswith("听译答-"):
            p = os.path.join(DIST, old)
            shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
            print("清理旧包:", old)

    os.makedirs(PKG, exist_ok=True)
    for item in ["extension", "server", "tools"]:
        shutil.copytree(os.path.join(ROOT, item), os.path.join(PKG, item), ignore=ignore)

    for f in ["README.md", ".gitignore", "启动本地服务.bat", "安装本地模型.bat", "听译答服务.exe"]:
        src = os.path.join(ROOT, f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(PKG, f))
            print("已包含:", f)
        else:
            print("跳过（不存在）:", f)

    models_dir = os.path.join(PKG, "models")
    os.makedirs(models_dir, exist_ok=True)
    for name in ["vosk", "en_zh", "translate-en_zh-1_9.argosmodel"]:
        s = os.path.join(ROOT, "models", name)
        d = os.path.join(models_dir, name)
        if os.path.isdir(s):
            shutil.copytree(s, d)
            print("已包含模型:", name)
        elif os.path.isfile(s):
            shutil.copy2(s, d)
            print("已包含模型包:", name)
        else:
            print("跳过模型（不存在）:", name)

    os.makedirs(os.path.join(models_dir, "qwen"), exist_ok=True)
    open(os.path.join(models_dir, "qwen", ".gitkeep"), "w", encoding="utf-8").close()
    for d in ["data", "recordings"]:
        os.makedirs(os.path.join(PKG, d), exist_ok=True)
        open(os.path.join(PKG, d, ".gitkeep"), "w", encoding="utf-8").close()

    if os.path.exists(ZIP_PATH):
        os.remove(ZIP_PATH)
    with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for root, dirs, files in os.walk(PKG):
            dirs[:] = [d for d in dirs if d not in {"__pycache__", "_metadata"}]
            for name in files:
                full = os.path.join(root, name)
                z.write(full, os.path.join(PKG_NAME, os.path.relpath(full, PKG)))

    size = os.path.getsize(ZIP_PATH) / 1024 / 1024
    print(f"\n压缩包: {ZIP_PATH}  {size:.1f} MB")

    key_re = re.compile(r"(?<![A-Za-z])sk-[A-Za-z0-9._-]{16,}")
    # 拆开写，避免脚本自身命中所要扫描的关键字
    BAD_MARKERS = ["941" + "70", "C:" + chr(92) + "Users", "E:" + chr(92) + "code"]
    hits = []
    for root, dirs, files in os.walk(PKG):
        for name in files:
            p = os.path.join(root, name)
            if name.endswith((".exe", ".png", ".bin", ".fst", ".mdl", ".ie", ".argosmodel", ".mat", ".int", ".ark")):
                continue
            if os.path.getsize(p) > 5 * 1024 * 1024:
                continue
            try:
                t = open(p, encoding="utf-8", errors="ignore").read()
            except Exception:
                continue
            if key_re.search(t) or any(m in t for m in BAD_MARKERS):
                hits.append(os.path.relpath(p, PKG))
    print("敏感信息命中:", hits or "无")
    print("\n下一步：把 dist 下的 zip 传到 GitHub Release（见 README「发布到 GitHub」）。")


if __name__ == "__main__":
    main()
