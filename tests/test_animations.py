"""動畫島：YouTube 播放清單 RSS → 每支影片對到一集。"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import animations_feed as af  # noqa: E402

FEED = b"""<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>\xe7\xa7\x91\xe5\xad\xb8\xe5\xa5\xbd\xe5\xa5\xbd\xe8\x81\xbd</title>
 <entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>EP.3 abc</title><published>2026-12-04T03:56:17+00:00</published>
  <media:group><media:description>d3</media:description></media:group></entry>
 <entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>trailer</title><published>2026-12-04T03:56:17+00:00</published>
  <media:group><media:description></media:description></media:group></entry>
</feed>"""


class AnimationFeed(unittest.TestCase):
    def test_parse_and_map(self):
        title, rows = af.parse_feed(FEED)
        self.assertEqual(title, "科學好好聽")
        self.assertEqual([r["id"] for r in rows], ["AAAAAAAAAAA", "BBBBBBBBBBB"])
        pl = {"id": "PLx", "prefix": "hd"}
        self.assertEqual(af.code_for(rows[0], pl, {}), "hd3")
        self.assertIsNone(af.code_for(rows[1], pl, {}))
        self.assertEqual(af.code_for(rows[1], pl, {"BBBBBBBBBBB": "hd9"}), "hd9")

    def test_every_video_has_an_episode_and_thumbnail(self):
        anim = ROOT / "data/animations.json"
        if not anim.exists():
            self.skipTest("還沒有動畫")
        codes = {e["code"] for e in json.loads((ROOT / "data/catalog.json").read_text(encoding="utf-8"))["episodes"]}
        for v in json.loads(anim.read_text(encoding="utf-8"))["videos"]:
            self.assertIn(v["code"], codes, v["title"])
            self.assertTrue(v.get("thumb") and (ROOT / v["thumb"]).exists(), v["id"])

    def test_animation_island_exists(self):
        islands = json.loads((ROOT / "data/islands.json").read_text(encoding="utf-8"))["islands"]
        self.assertTrue(any(i.get("videos") for i in islands))


if __name__ == "__main__":
    unittest.main()
