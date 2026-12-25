"""K 系列「好奇課堂」（2026-12-27 起每週日上架，共 72 集）的代碼解析。
標題照 metadata.md 的上架文字：〈好奇課堂 K305｜水蜘蛛搬家了！牠怎麼把一間空氣屋搬到池底？〉→ k305。
K305、K.305、EP.K305 都要對到 k305；也不能把現有集數的標題誤判成 k。"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from status_check import clean_title, code_from_title, load_drive_titles, load_overrides  # noqa: E402
from build_catalog import curiosity_code  # noqa: E402

K305 = "〈好奇課堂 K305｜水蜘蛛搬家了！牠怎麼把一間空氣屋搬到池底？〉"


class KSeriesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.titles, cls.overrides = load_drive_titles(), load_overrides()

    def code(self, title):
        return code_from_title(title, self.titles, self.overrides)[0]

    def test_k_formats(self):
        for t in (K305, "〈好奇課堂 K.305｜水蜘蛛搬家了！〉", "〈水蜘蛛搬家了！｜EP.K305〉", "〈好奇課堂 EP.K305｜水蜘蛛搬家了！〉"):
            self.assertEqual(self.code(t), "k305", t)
        self.assertEqual(self.code("〈好奇課堂 K505｜某個主題〉"), "k505")

    def test_clean_title_drops_k_prefix(self):
        self.assertEqual(clean_title(K305), "水蜘蛛搬家了！牠怎麼把一間空氣屋搬到池底？")
        self.assertEqual(clean_title("〈水蜘蛛搬家了！｜EP.K305〉"), "水蜘蛛搬家了！")

    def test_not_k(self):
        for t in ("〈XK305 測試〉", "〈OK3050〉", "〈地球大寶箱：閃亮寶石與用不完的能量｜EP.130〉", "〈跳進南極冰海！｜SP.67〉"):
            self.assertNotEqual(self.code(t), "k305", t)
        self.assertEqual(self.code("〈地球大寶箱：閃亮寶石與用不完的能量｜EP.130〉"), "130")

    def test_existing_titles_never_become_k(self):
        status = json.loads((ROOT / "data/status.json").read_text(encoding="utf-8"))
        for code, records in status["episodes"].items():
            for rec in records:
                if "好奇課堂" not in rec["title"]:
                    self.assertFalse((self.code(rec["title"]) or "").startswith("k"), rec["title"])

    def test_curiosity_feed_also_knows_k(self):
        self.assertEqual(curiosity_code(K305, None)[0], "k305")
        self.assertEqual(curiosity_code("〈第十三集｜恐龍探險系列｜六千六百萬年前的春天〉", None)[0], "hd13")


if __name__ == "__main__":
    unittest.main()
