"""Run with python -m unittest discover -s examples/deepseek-harness."""
import unittest

from PIL import Image

from generate import HEIGHT, WIDTH, scene_layer


class SceneLayerTest(unittest.TestCase):
    def setUp(self):
        self.color = (60, 120, 180)
        self.source = Image.new('RGB', (80, 45), self.color)

    def test_art_covers_entire_crop_even_when_requested_height_is_small(self):
        for top, art_height in ((8, 420), (8, 448), (80, 440), (0, 1)):
            with self.subTest(top=top, art_height=art_height):
                scene = scene_layer(self.source, art_height, top)
                self.assertEqual(scene.size, (WIDTH, HEIGHT))
                self.assertEqual(scene.getextrema(), tuple((c, c) for c in self.color))

    def test_invalid_crop_inputs_are_rejected(self):
        for top, art_height in ((-1, 520), (8, 0)):
            with self.subTest(top=top, art_height=art_height), self.assertRaises(ValueError):
                scene_layer(self.source, art_height, top)
