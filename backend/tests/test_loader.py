import unittest

from app.loader import load_campaign


class CampaignTests(unittest.TestCase):
    def test_sample_campaign_loads_and_covers_the_war(self) -> None:
        data = load_campaign()
        self.assertTrue(data.meta.sample)
        self.assertIn("示例", data.meta.disclaimer)
        self.assertEqual(data.meta.start, "1950-06-25")
        self.assertEqual(data.meta.end, "1953-07-27")
        self.assertEqual(sum(1 for phase in data.phases if phase.marker), 4)
        self.assertEqual(len(data.battles), 4)
        self.assertGreaterEqual(len(data.keyframes), 4)
        for frame in data.keyframes:
            self.assertTrue(any(line.id == "front" for line in frame.frontLines))


if __name__ == "__main__":
    unittest.main()
