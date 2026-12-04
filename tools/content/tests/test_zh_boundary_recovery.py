import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from alignment_contract import ZH_BOUNDARY_RECOVERY_RECIPE, BOUNDARY_RECOGNIZER, site_fingerprint
from boundary_quality import verified_boundary_artifact
from quiet_gaps import digest
from zh_boundary_recovery import ZH_RECOVERY_POLICY, zh_spoken_text


class ZhBoundaryRecoveryTests(unittest.TestCase):
    def test_spoken_override_preserves_canonical_text_and_validates_proof_digest(self):
        key = 'psalms:3:zh'
        canonical = '有许多人议论我说，他得不着神的帮助。（细拉）'
        spoken = zh_spoken_text(key, 2, canonical)
        self.assertEqual(spoken, '有许多人议论我说，他得不着神的帮助。')

        verses = [{'number': 2, 'text': canonical}]
        text_sha = hashlib.sha256(json.dumps(verses, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
        chars = [c for c in spoken if c.isalnum()]
        words = [{'word': ch, 'start': 2.0 + i * 0.2, 'end': 2.15 + i * 0.2, 'score': 0.9} for i, ch in enumerate(chars)]
        rev = {
            'policy': ZH_RECOVERY_POLICY,
            'sourceAudioSha256': 'a' * 64,
            'sourceFingerprint': 'b' * 64,
            'sourceRecipe': 'acoustic-joint-padding-v14-test',
            'verseProofs': [{
                'verse': 2,
                'spokenText': spoken,
                'verseSamples': [30400, 96000],
                'verseRms': 0.1,
                'headPause': {'samples': [30080, 30400], 'rms': 0.005},
                'tailPause': {'samples': [95680, 96000], 'rms': 0.004},
            }],
            'trailingEchoProof': None,
            'verifiedHeadingGap': None,
            'recoveredAt': '2026-12-04T00:00:00Z',
        }
        rev['id'] = digest(rev)
        artifact = {
            'key': key,
            'sourceAudioSha256': 'a' * 64,
            'textSha256': text_sha,
            'duration': 10.0,
            'accepted': True,
            'issues': [],
            'qualityRecipe': ZH_BOUNDARY_RECOVERY_RECIPE,
            'recognizer': BOUNDARY_RECOGNIZER,
            'fingerprint': site_fingerprint('a' * 64, text_sha, 'zh', ZH_BOUNDARY_RECOVERY_RECIPE, BOUNDARY_RECOGNIZER),
            'boundarySourceVerses': verses,
            'expectedVerseNumbers': [2],
            'unclaimedSpeech': [],
            'cues': [{'verse': 2, 'text': canonical, 'start': 1.9, 'end': 6.0}],
            'checks': [{'verse': 2, 'text': canonical, 'spokenText': spoken, 'alignedWords': words, 'searchRange': [1.5, 6.5], 'boundaryVerified': True}],
            'zhBoundaryRecovery': rev,
        }
        self.assertTrue(verified_boundary_artifact(artifact))

        tampered = copy.deepcopy(artifact)
        tampered['zhBoundaryRecovery']['verseProofs'][0]['headPause']['rms'] = 0.001
        self.assertFalse(verified_boundary_artifact(tampered))

        missing_policy = copy.deepcopy(artifact)
        missing_policy['missingVerses'] = [2]
        self.assertFalse(verified_boundary_artifact(missing_policy))


if __name__ == '__main__':
    unittest.main()
