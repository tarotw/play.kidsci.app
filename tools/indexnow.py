"""用 IndexNow 通知 Bing（還有 Yandex、Naver、Seznam）：這些網址有更新，請來重新抓。

為什麼：ChatGPT 搜尋和 Microsoft Copilot 用的是 Bing 的索引；Bing 收得快，AI 搜尋才找得到這裡。
金鑰是根目錄的 <32 位十六進位>.txt（檔名＝內容），IndexNow 會回來讀它確認網站是我們的。
只送 sitemap.xml 裡有的網址（和 llms.txt），所以改到 js／css／圖片時，送的是它所在的那一頁。

用法（在專案根目錄）：
  python3 tools/indexnow.py --range <舊提交>..<新提交>   # 只送這段提交改到的頁面（GitHub Actions 用）
  python3 tools/indexnow.py --all                        # 整份 sitemap 都送一次
  加 --dry-run 只列出要送的網址，不送出。
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = (ROOT / "CNAME").read_text(encoding="utf-8").strip()
SITE = f"https://{HOST}/"
EXTRA = ["llms.txt", "llms-full.txt"]


def key():
    for p in ROOT.glob("*.txt"):
        if re.fullmatch(r"[0-9a-f]{32}", p.stem) and p.read_text(encoding="utf-8").strip() == p.stem:
            return p.stem
    sys.exit("找不到 IndexNow 金鑰檔（根目錄的 <32 位十六進位>.txt）")


def sitemap_urls():
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    tree = ET.parse(ROOT / "sitemap.xml")
    urls = [e.text.strip() for e in tree.getroot().findall("s:url/s:loc", ns)]
    return urls + [SITE + x for x in EXTRA if (ROOT / x).exists()]


def changed_urls(rng, known):
    out = subprocess.run(["git", "diff", "--name-only", rng], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    urls = []
    for path in out:
        if path in EXTRA:
            u = SITE + path
        else:
            # 改到的檔案 → 往上找最近一個有 index.html 的資料夾 → 那一頁
            d = pathlib.PurePosixPath(path).parent
            u = None
            while True:
                if (ROOT / d / "index.html").exists():
                    u = SITE if str(d) == "." else f"{SITE}{d}/"
                    break
                if str(d) == ".":
                    break
                d = d.parent
        if u and u in known and u not in urls:
            urls.append(u)
    return urls


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--range")
    g.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    known = sitemap_urls()
    urls = known if a.all else changed_urls(a.range, set(known))
    print(f"IndexNow：{len(urls)} 個網址")
    for u in urls[:30]:
        print("  " + u)
    if len(urls) > 30:
        print(f"  …還有 {len(urls) - 30} 個")
    if not urls or a.dry_run:
        return
    k = key()
    for i in range(0, len(urls), 10000):
        body = json.dumps({"host": HOST, "key": k, "keyLocation": f"{SITE}{k}.txt", "urlList": urls[i:i + 10000]}).encode()
        req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                     headers={"Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                print(f"送出 {len(urls[i:i + 10000])} 個：HTTP {r.status}（200／202 都是收到了）")
        except urllib.error.HTTPError as e:
            print(f"送出失敗：HTTP {e.code} {e.read()[:300]!r}")
            sys.exit(1)


if __name__ == "__main__":
    main()
