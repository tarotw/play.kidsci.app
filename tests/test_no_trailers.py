"""宇宙島不收錄預告片（使用者 2026-11-30 再次確認）：目錄、單集頁、sitemap 都不能有預告。
build_catalog.py 會濾掉 Firstory 標成預告的、不到 1 分鐘的，還有標題寫「預告」的集數。"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRAILER = re.compile(r"預告|trailer|teaser", re.I)


class NoTrailersTest(unittest.TestCase):
    def test_catalog_has_no_trailers(self):
        for e in json.loads((ROOT / "data/catalog.json").read_text(encoding="utf-8"))["episodes"]:
            self.assertIsNone(TRAILER.search(e["title"]), f"{e['code']} 看起來是預告：{e['title']}")
            ms = (e.get("listen") or {}).get("duration")
            if ms:
                self.assertGreaterEqual(ms, 60, f"{e['code']} 太短，可能是預告：{ms} 秒")

    def test_listen_links_are_not_trailer_links(self):
        for e in json.loads((ROOT / "data/catalog.json").read_text(encoding="utf-8"))["episodes"]:
            for url in (e.get("listen") or {}).values():
                if isinstance(url, str):
                    self.assertNotIn("%E9%A0%90%E5%91%8A", url, f"{e['code']} 的收聽連結是預告片：{url}")  # 「預告」的網址編碼


if __name__ == "__main__":
    unittest.main()
