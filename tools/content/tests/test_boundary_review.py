import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


class BoundaryReviewTests(unittest.TestCase):
    @unittest.skipUnless(importlib.util.find_spec('numpy'), 'Waveform RMS is checked in the remote alignment environment')
    def test_spelling_and_word_differences_do_not_block_strong_acoustic_edges(self):
        self.assertIsNotNone(importlib.util.find_spec('boundary_review'))
        from boundary_review import BoundaryAligner
        alignment = types.ModuleType('whisperx.alignment')
        alignment.align = lambda *args, **kwargs: {'segments': [{'words': [
            {'word': 'Johanan', 'start': 2, 'end': 2.8, 'score': .9},
            {'word': 'son', 'start': 3, 'end': 3.3, 'score': .9},
            {'word': 'of', 'start': 3.4, 'end': 3.5, 'score': .8},
            {'word': 'Kareah.', 'start': 3.6, 'end': 4.2, 'score': .85}]}]}
        package = types.ModuleType('whisperx');package.__path__ = []
        engine = BoundaryAligner.__new__(BoundaryAligner)
        engine.locale, engine.model, engine.metadata, engine.device = 'en', object(), {}, 'cpu'
        engine.normalize = lambda text: ''.join(c.lower() for c in text if c.isalnum())
        with patch.dict(sys.modules, {'whisperx': package, 'whisperx.alignment': alignment}):
            cue, check = engine.verify_range([0] * 160000,
                {'verse': 14, 'text': 'Johanan son of Kareah.'}, 1, 5, initial='Johanan son of Korea.')
        self.assertIsNotNone(cue)
        self.assertTrue(check['boundaryVerified'])
        self.assertEqual(check['independentTranscript'], 'Johanan son of Korea.')
        self.assertFalse(check['phoneticVerified'])
        self.assertFalse(check['independentlyReheard'])
        self.assertGreater(check['normalizedErrorRate'], .025)
        self.assertEqual(list(engine.retry_transcripts(b'unused')), [])

    def test_boundary_mode_never_demands_a_letter_for_letter_gap_replay(self):
        self.assertIsNotNone(importlib.util.find_spec('boundary_review'))
        from boundary_review import BoundaryAligner
        engine = BoundaryAligner.__new__(BoundaryAligner)
        cues = [{'verse': 1, 'start': 2, 'end': 5}]
        gaps = [{'kind': 'between-verses', 'start': 3, 'end': 4, 'text': 'Korea'}]
        self.assertEqual(engine.assess_gaps([], gaps, cues, []), [])

    @unittest.skipUnless(importlib.util.find_spec('numpy'), 'Checks numpy.float64 parity with JSON float rounding')
    def test_numpy_float64_timestamps_round_identically_to_json_floats(self):
        import numpy as np
        from boundary_quality import verse_boundary
        from joint_padding import allocate_padding
        words_py = [{'word': '起', 'start': 241.64, 'end': 242.0, 'score': 0.9},
                    {'word': '初', 'start': 256.5, 'end': 256.725, 'score': 0.9}]
        words_np = [{**w, 'start': np.float64(w['start']), 'end': np.float64(w['end'])} for w in words_py]
        cue_py, _ = verse_boundary(words_py, [241.22, 256.7455], 257.071, 'zh', reference='起初',
                                   signal={'headRms': 0.0, 'tailRms': 0.0, 'verseRms': 0.05})
        cue_np, _ = verse_boundary(words_np, [241.22, np.float64(256.7455)], 257.071, 'zh', reference='起初',
                                   signal={'headRms': 0.0, 'tailRms': 0.0, 'verseRms': 0.05})
        self.assertEqual(cue_np, cue_py)
        chk1_py = {'verse': 1, 'alignedWords': [{'word': '甲', 'start': 103.88, 'end': 107.689, 'score': 0.9}]}
        chk2_py = {'verse': 2, 'alignedWords': [{'word': '乙', 'start': 107.7, 'end': 112.28, 'score': 0.9}]}
        chk1_np = {'verse': 1, 'alignedWords': [{'word': '甲', 'start': np.float64(103.88), 'end': np.float64(107.689), 'score': 0.9}]}
        chk2_np = {'verse': 2, 'alignedWords': [{'word': '乙', 'start': np.float64(107.7), 'end': np.float64(112.28), 'score': 0.9}]}
        cues = [{'verse': 1, 'start': 103.88, 'end': 107.769}, {'verse': 2, 'start': 107.62, 'end': 112.28}]
        self.assertEqual(allocate_padding([chk1_np, chk2_np], cues, 400.0),
                         allocate_padding([chk1_py, chk2_py], cues, 400.0))


if __name__ == '__main__':
    unittest.main()
