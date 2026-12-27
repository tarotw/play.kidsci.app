"""標題貼錯的暫時修正（data/title_fixes.json）與好奇號三個平台用代碼對起來。"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build_catalog  # noqa: E402

WRONG = "黑暗之後：誰活下來了？熱感應眼鏡和撐過大滅絕的倖存者"
RIGHT = "畢業考揭曉！恐龍還在我們身邊：麝雉寶寶的翅膀爪、鴕鳥的兩根腳趾和窗外的麻雀"


class TempData:
    def __init__(self, files):
        self.files = files

    def __enter__(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = Path(self.tmp.name)
        for name, data in self.files.items():
            (d / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        self.old, build_catalog.DATA = build_catalog.DATA, d
        self.quiet = contextlib.redirect_stdout(io.StringIO())  # 測試時不印，免得被當成建置印出的「可以刪掉」
        self.quiet.__enter__()
        return d

    def __exit__(self, *exc):
        self.quiet.__exit__(*exc)
        build_catalog.DATA = self.old
        self.tmp.cleanup()


FIX = {"fixes": [{"code": "hd15", "wrong": WRONG, "title": RIGHT}]}


class TitleFixTest(unittest.TestCase):
    def test_wrong_title_is_replaced(self):
        eps = [{"code": "hd15", "title": WRONG}, {"code": "hd14", "title": WRONG}]
        with TempData({"title_fixes.json": FIX}):
            build_catalog.apply_title_fixes(eps)
        self.assertEqual(eps[0]["title"], RIGHT)
        self.assertEqual(eps[1]["title"], WRONG)  # 只改指定的那一集

    def test_platform_fixed_title_wins(self):
        for new in (RIGHT, "畢業考揭曉！恐龍還在我們身邊"):
            eps = [{"code": "hd15", "title": new}]
            with TempData({"title_fixes.json": FIX}):
                build_catalog.apply_title_fixes(eps)
            self.assertEqual(eps[0]["title"], new)  # 不會蓋回舊標題，也不會蓋掉平台的新寫法

    def test_real_fix_file_targets_existing_wrong_title(self):
        fixes = json.loads((Path(__file__).resolve().parents[1] / "data" / "title_fixes.json").read_text(encoding="utf-8"))["fixes"]
        for f in fixes:
            self.assertTrue(f["code"] and f["wrong"] and f["title"] and f["wrong"] != f["title"])


def item(n, title, **kw):
    return {"title": f"〈第{n}集｜恐龍探險系列｜{title}〉", **kw}


class CuriosityByCodeTest(unittest.TestCase):
    def run_feed(self, rss_title, apple_title, spotify_title):
        data = {"show": {}, "rss": [item("十五", rss_title, guid="g15", duration=972, pubDate="Fri, 25 Dec 2026 22:02:10 GMT", episodeType="full")],
                "apple": [item("十五", apple_title, guid="g15", url="https://podcasts.apple.com/tw/podcast/x/id6829081115?i=1", ms=972000)],
                "spotify": [item("十五", spotify_title, url="https://open.spotify.com/episode/abc")]}
        with TempData({"curiosity.json": data}):
            _, out = build_catalog.curiosity_episodes({}, [], {"era:life": {"zones": [{"name": "恐龍", "words": []}]}}, {})
        return out

    def test_firstory_renamed_before_apple(self):
        out = self.run_feed(RIGHT, WRONG, WRONG)
        self.assertEqual([e["code"] for e in out], ["hd15"])  # 同一集，不會多出一集
        self.assertEqual(out[0]["title"], RIGHT)  # 以 Firstory 為準
        self.assertIn("apple", out[0]["listen"])  # Apple 標題還沒跟上，連結照樣接得上
        self.assertIn("spotify", out[0]["listen"])

    def test_same_titles_unchanged(self):
        out = self.run_feed(WRONG, WRONG, WRONG)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["title"], WRONG)
        self.assertEqual(out[0]["listen"]["apple"], "https://podcasts.apple.com/tw/podcast/x/id6829081115?i=1")


if __name__ == "__main__":
    unittest.main()
