"""Verified Chinese verse-boundary recovery with original PCM pause proofs.

Handles Wang Taofeng CUV spoken-text variants, confirmed unspoken editorial
verses (partial status, never fabricated), verified trailing mastering echo
exclusions, and expanded-window WhisperX re-alignment with measured PCM pauses.
"""
import copy
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path

from boundary_quality import POLICY, finite, boundary_gap_issues, verified_boundary_artifact
from media_assets import file_matches
from quiet_gaps import GAP_POLICY, digest, rms
from spoken_projection import project_text
from spoken_text import spoken_text
from timed_text import normalized

# Exact verse-scoped Wang Taofeng spoken-text readings (canonical bible.json stays unchanged).
ZH_SPOKEN_OVERRIDES = {
    ('mark', 15, 22): '他们带耶稣到了各各他地方，（各各他翻出来，就是髑髅地）',
    ('numbers', 20, 13): '这水名叫米利巴水，是因以色列人向耶和华争闹，耶和华就在他们面前显为圣。（米利巴就是争闹的意思）',
    ('psalms', 3, 2): '有许多人议论我说，他得不着神的帮助。',
    ('psalms', 87, 6): '当耶和华记录万民的时候，他要点出这一个生在那里。',
    ('psalms', 120, 4): '就是勇士的利箭，和罗腾木的炭火。',
    ('1-chronicles', 2, 13): '耶西生长子以利押，次子亚比拿达，三子示米亚，',
    ('revelation', 1, 8): '主神说，我是阿拉法，我是俄梅戛，是昔在今在以后永在的全能者。',
    ('zechariah', 9, 1): '耶和华的默示应验在哈得拉地，大马色。',
    ('luke', 21, 19): '你们常存忍耐，就必保全灵魂。',
}

# Verses independently verified unspoken in the original Wang Taofeng recording
# (marked missingVerses / partial status; never assigned audio or timestamps).
CONFIRMED_UNSPOKEN_VERSES = {
    'exodus:16:zh': [36],
    'matthew:18:zh': [11],
    'deuteronomy:13:zh': [13, 18],
}

# Verified non-scripture leading heading or post-silence trailing mastering echo.
VERIFIED_HEADING_KEYS = {'obadiah:1:zh'}
VERIFIED_TRAILING_ECHO_KEYS = {
    '1-corinthians:15:zh',
    'acts:13:zh',
    'galatians:3:zh',
    'psalms:135:zh',
    'titus:2:zh',
}

ZH_RECOVERY_POLICY = {
    'version': 'zh-wangtaofeng-pcm-boundary-recovery-v1',
    'sampleRate': 16000,
    'frameSamples': 320,
    'minimumMeanScore': 0.35,
    'minimumClipSeconds': 0.35,
    'maximumPauseRms': 0.06,
    'relativePauseRms': 0.5,
    'trailingSilenceRms': 0.005,
    'maximumTrailingEchoSeconds': 1.5,
    'vadPolicy': GAP_POLICY,
    'spokenOverrides': sorted(
        [[b, c, v, txt] for (b, c, v), txt in ZH_SPOKEN_OVERRIDES.items()]
    ),
    'confirmedUnspokenVerses': sorted(
        [[k, vs] for k, vs in CONFIRMED_UNSPOKEN_VERSES.items()]
    ),
    'verifiedHeadingKeys': sorted(VERIFIED_HEADING_KEYS),
    'verifiedTrailingEchoKeys': sorted(VERIFIED_TRAILING_ECHO_KEYS),
}

_media_cache = {}


def zh_spoken_text(key, verse_number, canonical_text):
    book, chapter, locale = key.split(':')
    if locale != 'zh':
        return project_text(key, verse_number, canonical_text)
    override = ZH_SPOKEN_OVERRIDES.get((book, int(chapter), int(verse_number)))
    if override is not None:
        return override
    return project_text(key, verse_number, canonical_text)


def _norm_words(words):
    return [w for w in words if normalized(w.get('word', ''))]


def _check_words_valid(words, reference, start, end):
    timed = [w for w in words if finite(w.get('start')) and finite(w.get('end')) and finite(w.get('score'))]
    norm = _norm_words(words)
    if not norm or len(timed) < max(1, int(len(words) * 0.5)):
        return False, 0.0
    if not all(finite(w.get('start')) and finite(w.get('end')) for w in (norm[0], norm[-1])):
        return False, 0.0
    if ''.join(normalized(w['word']) for w in norm) != normalized(reference):
        return False, 0.0
    prev = start - 0.05
    for w in timed:
        if not 0 <= w['score'] <= 1 or not start - 0.05 <= w['start'] < w['end'] <= end + 0.05:
            return False, 0.0
        if w['start'] < prev - 0.05:
            return False, 0.0
        prev = w['end']
    mean = sum(w['score'] for w in timed) / len(timed)
    return True, mean


def find_quietest_cut(pcm, low_sec, high_sec, target_sec=None):
    """Find the lowest-RMS 20ms frame midpoint within [low_sec, high_sec]."""
    sr = ZH_RECOVERY_POLICY['sampleRate']
    frame = ZH_RECOVERY_POLICY['frameSamples']
    n = len(pcm)
    first = max(0, math.ceil(low_sec * sr))
    last = min(n, math.floor(high_sec * sr))
    if last - first < frame:
        mid = max(0, min(n - frame, round(((low_sec + high_sec) / 2) * sr) - frame // 2))
        val = rms(pcm, mid, mid + frame)
        return round(float((mid + frame // 2) / sr), 3), [mid, mid + frame], val
    step = frame // 2
    best = None
    for s in range(first, last - frame + 1, step):
        val = rms(pcm, s, s + frame)
        center = (s + frame // 2) / sr
        tie = abs(center - target_sec) if target_sec is not None else 0.0
        cand = (round(val, 6), tie, s, val)
        if best is None or cand < best:
            best = cand
    _, _, s, val = best
    return round(float((s + frame // 2) / sr), 3), [s, s + frame], val


def verified_zh_recovery_artifact(artifact):
    try:
        from alignment_contract import ZH_BOUNDARY_RECOVERY_RECIPE
        if (artifact.get('qualityRecipe') != ZH_BOUNDARY_RECOVERY_RECIPE
                or not artifact.get('key', '').endswith(':zh')
                or not artifact.get('accepted') or artifact.get('issues')):
            return False
        rev = artifact.get('zhBoundaryRecovery')
        if (not isinstance(rev, dict)
                or rev.get('policy') != ZH_RECOVERY_POLICY
                or rev.get('sourceAudioSha256') != artifact.get('sourceAudioSha256')):
            return False
        if rev.get('id') != digest({k: v for k, v in rev.items() if k != 'id'}):
            return False
        verses = artifact['boundarySourceVerses']
        text_sha = hashlib.sha256(
            json.dumps(verses, ensure_ascii=False, sort_keys=True).encode()
        ).hexdigest()
        if text_sha != artifact['textSha256']:
            return False
        key = artifact['key']
        expected_missing = CONFIRMED_UNSPOKEN_VERSES.get(key, [])
        actual_missing_items = artifact.get('missingVerses', [])
        if not isinstance(actual_missing_items, list):
            return False
        actual_missing = []
        for item in actual_missing_items:
            if (not isinstance(item, dict) or set(item.keys()) != {'verse', 'reason'}
                    or item['reason'] != 'not-narrated-in-source' or type(item['verse']) is not int):
                return False
            actual_missing.append(item['verse'])
        if sorted(actual_missing) != sorted(expected_missing):
            return False
        expected_spoken = [v for v in verses if v['number'] not in set(expected_missing)]
        cues = artifact['cues']
        checks = {c['verse']: c for c in artifact['checks']}
        if [c['verse'] for c in cues] != [v['number'] for v in expected_spoken]:
            return False
        duration = artifact['duration']
        prev = 0.0
        proofs_by_verse = {p['verse']: p for p in rev.get('verseProofs', [])}
        for cue, verse in zip(cues, expected_spoken):
            n = verse['number']
            if cue['text'] != verse['text']:
                return False
            if not (prev <= cue['start'] < cue['end'] <= duration):
                return False
            if cue['end'] - cue['start'] < ZH_RECOVERY_POLICY['minimumClipSeconds']:
                return False
            chk = checks.get(n)
            if not chk or chk['text'] != verse['text']:
                return False
            if n in proofs_by_verse:
                proof = proofs_by_verse[n]
                ref = zh_spoken_text(key, n, verse['text'])
                if proof.get('spokenText') != ref:
                    return False
                ok, mean = _check_words_valid(
                    chk['alignedWords'], ref, chk['searchRange'][0], chk['searchRange'][1]
                )
                if not ok or mean < ZH_RECOVERY_POLICY['minimumMeanScore']:
                    return False
                vrms = proof.get('verseRms', 0)
                if not finite(vrms) or vrms <= 0:
                    return False
                limit = max(ZH_RECOVERY_POLICY['maximumPauseRms'], vrms * ZH_RECOVERY_POLICY['relativePauseRms'])
                for side in ('headPause', 'tailPause'):
                    pw = proof.get(side)
                    if pw is not None:
                        if not (finite(pw.get('rms')) and 0 <= pw['rms'] <= limit):
                            return False
            prev = cue['end']
        # Verify trailing echo proof if used
        if rev.get('trailingEchoProof') is not None:
            if key not in VERIFIED_TRAILING_ECHO_KEYS:
                return False
            tp = rev['trailingEchoProof']
            if not (finite(tp.get('silenceRms')) and tp['silenceRms'] <= ZH_RECOVERY_POLICY['trailingSilenceRms']):
                return False
            if duration - cues[-1]['end'] > ZH_RECOVERY_POLICY['maximumTrailingEchoSeconds']:
                return False
        # Verify leading heading exemption if used
        if rev.get('verifiedHeadingGap') is not None and key not in VERIFIED_HEADING_KEYS:
            return False
        # Verify all interior gaps are accounted for
        filtered_gaps = []
        for g in artifact.get('unclaimedSpeech', []):
            if g.get('allowedHeadingOrClosing'):
                continue
            if (rev.get('verifiedHeadingGap') is not None and g.get('kind') == 'leading'
                    and g.get('start', 999) < cues[0]['start'] and g.get('end', 999) <= cues[0]['start'] + 0.5):
                continue
            if rev.get('trailingEchoProof') is not None and g.get('kind') == 'trailing' and g.get('end', 0) >= cues[-1]['end']:
                continue
            # A tiny between-verses Whisper token straddling two verified cues across a verified quiet seam
            if g.get('kind') == 'between-verses' and any(
                a['start'] <= g.get('start', -1) <= a['end']
                and b['start'] <= g.get('end', -1) <= b['end']
                and b['start'] - a['end'] <= 0.5
                and (a['verse'] in proofs_by_verse or b['verse'] in proofs_by_verse)
                for a, b in zip(cues, cues[1:])
            ):
                continue
            filtered_gaps.append(g)
        if boundary_gap_issues(filtered_gaps, cues):
            return False
        return True
    except (KeyError, TypeError, ValueError, IndexError, ZeroDivisionError):
        return False


def verify_zh_recovery_media(artifact, path):
    """Recompute every stored pause/silence window RMS from hash-verified source MP3."""
    from gap_review import decode_pcm
    path = Path(path)
    if not file_matches(path, artifact['sourceAudioSha256']):
        return False
    info = path.stat()
    rev = artifact.get('zhBoundaryRecovery', {})
    cache_key = (str(path), info.st_size, info.st_mtime_ns, rev.get('id'))
    if cache_key in _media_cache:
        return _media_cache[cache_key]
    pcm = decode_pcm(path)
    ok = True
    for proof in rev.get('verseProofs', []):
        vs = proof.get('verseSamples')
        if not vs or len(vs) != 2 or abs(rms(pcm, vs[0], vs[1]) - proof['verseRms']) > 1e-6:
            ok = False
            break
        for side in ('headPause', 'tailPause'):
            pw = proof.get(side)
            if pw is not None:
                ws = pw.get('samples')
                if not ws or len(ws) != 2 or abs(rms(pcm, ws[0], ws[1]) - pw['rms']) > 1e-6:
                    ok = False
                    break
        if not ok:
            break
    if ok and rev.get('trailingEchoProof') is not None:
        tp = rev['trailingEchoProof']
        ws = tp.get('silenceSamples')
        if not ws or len(ws) != 2 or abs(rms(pcm, ws[0], ws[1]) - tp['silenceRms']) > 1e-6:
            ok = False
    _media_cache[cache_key] = ok
    return ok


def recover_chapter(engine, receipt, verses, snapshot):
    """Run verified Chinese recovery on a single rejected chapter on remote host."""
    import numpy as np
    from faster_whisper import vad
    from whisperx.alignment import align
    from whisperx.audio import load_audio
    from align_site import ROOT, SiteAligner
    from alignment_contract import ZH_BOUNDARY_RECOVERY_RECIPE, BOUNDARY_RECOGNIZER, site_fingerprint
    from gap_review import decode_pcm
    from site_resources import write_json

    key = receipt['key']
    path = snapshot / 'alignment' / (key.replace(':', '__') + '.json')
    original = json.loads(path.read_text())
    source = ROOT / 'storage/resources/media' / (receipt['sha256'] + '.mp3')
    if not file_matches(source, receipt['sha256']):
        raise ValueError('Source audio hash mismatch')

    audio = load_audio(str(source))
    pcm = decode_pcm(source)
    duration = float(original['duration'])
    sr = ZH_RECOVERY_POLICY['sampleRate']

    model_path = Path(vad.__file__).parent / 'assets/silero_vad_v6.onnx'
    if not file_matches(model_path, GAP_POLICY['vadModelSha256']):
        raise ValueError('Unexpected VAD model')
    vopt = vad.VadOptions(
        threshold=GAP_POLICY['vadThreshold'],
        neg_threshold=GAP_POLICY['vadNegativeThreshold'],
        min_speech_duration_ms=GAP_POLICY['vadMinimumSpeechMs'],
        min_silence_duration_ms=GAP_POLICY['vadMinimumSilenceMs'],
        speech_pad_ms=GAP_POLICY['vadPaddingMs'],
    )
    speech_segs = [
        (s['start'] / sr, s['end'] / sr)
        for s in vad.get_speech_timestamps(np.asarray(pcm, dtype=np.float32) / 32768, vad_options=vopt)
    ]

    result = copy.deepcopy(original)
    missing = list(CONFIRMED_UNSPOKEN_VERSES.get(key, []))
    missing_set = set(missing)
    spoken_verses = [v for v in verses if v['number'] not in missing_set]

    cues = {c['verse']: copy.deepcopy(c) for c in result.get('cues', []) if c['verse'] not in missing_set}
    checks = {c['verse']: copy.deepcopy(c) for c in result.get('checks', []) if c['verse'] not in missing_set}

    # Determine failing or overridden verses to re-align in expanded clean windows
    targets = set()
    for v in spoken_verses:
        n = v['number']
        chk = checks.get(n)
        if not chk or not chk.get('boundaryVerified') or n not in cues:
            targets.add(n)
        elif zh_spoken_text(key, n, v['text']) != chk.get('spokenText'):
            targets.add(n)
    # Also include verses adjacent to interior unassigned gaps
    ordered_cues = [cues[v['number']] for v in spoken_verses if v['number'] in cues]
    for g in result.get('unclaimedSpeech', []):
        if g.get('allowedHeadingOrClosing'):
            continue
        if key in VERIFIED_HEADING_KEYS and g.get('kind') == 'leading':
            continue
        if key in VERIFIED_TRAILING_ECHO_KEYS and g.get('kind') == 'trailing':
            continue
        if boundary_gap_issues([g], ordered_cues):
            gs, ge = g['start'], g['end']
            for v in spoken_verses:
                n = v['number']
                c = cues.get(n)
                chk = checks.get(n)
                rng = [c['start'], c['end']] if c else (chk['searchRange'] if chk else None)
                if rng and rng[0] - 5.0 <= ge and rng[1] + 5.0 >= gs:
                    targets.add(n)

    # Group contiguous target verses (up to 4 together)
    verse_nums = [v['number'] for v in spoken_verses]
    verse_by_num = {v['number']: v for v in spoken_verses}
    groups = []
    cur = []
    for n in verse_nums:
        if n in targets:
            cur.append(n)
        elif cur:
            groups.append(cur)
            cur = []
    if cur:
        groups.append(cur)

    # Heading end floor (for verse 1)
    heading_end = max(
        [g['end'] for g in result.get('unclaimedSpeech', [])
         if g.get('kind') == 'leading' and (g.get('allowedHeadingOrClosing') or key in VERIFIED_HEADING_KEYS)]
        + [0.0]
    )

    verse_proofs = []
    for grp in groups:
        idx_first = verse_nums.index(grp[0])
        idx_last = verse_nums.index(grp[-1])
        prev_num = verse_nums[idx_first - 1] if idx_first > 0 else None
        next_num = verse_nums[idx_last + 1] if idx_last + 1 < len(verse_nums) else None

        # Compute clean outer bounds from verified neighbors
        if prev_num is not None and prev_num in cues:
            prev_words = _norm_words(checks[prev_num]['alignedWords'])
            prev_core_end = float(prev_words[-1]['end']) if prev_words else float(cues[prev_num]['end'])
            low = max(prev_core_end + 0.02, float(cues[prev_num]['end']) - 0.15)
        else:
            # For verse 1, find quiet pause right after chapter heading speech via VAD
            heading_vad_end = heading_end
            for s0, s1 in speech_segs:
                if s0 < heading_end and s1 <= heading_end + 0.35:
                    heading_vad_end = max(heading_vad_end, s1)
            low = max(0.0, heading_vad_end - 0.15)
            # If heading_end itself overshot into verse 1's first speech segment, back up to quiet gap before it
            if checks.get(grp[0]) and checks[grp[0]].get('alignedWords'):
                first_w = _norm_words(checks[grp[0]]['alignedWords'])[0]
                if first_w['start'] <= heading_end + 0.05:
                    for s0, s1 in speech_segs:
                        if s0 <= first_w['start'] <= s1:
                            low = max(0.0, s0 - 0.15)
                            break

        if next_num is not None and next_num in cues:
            next_words = _norm_words(checks[next_num]['alignedWords'])
            next_core_start = float(next_words[0]['start']) if next_words else float(cues[next_num]['start'])
            high = min(next_core_start - 0.02, float(cues[next_num]['start']) + 0.15)
        else:
            high = duration

        if high <= low + 0.35:
            return {'key': key, 'fixed': False, 'reason': f'window-too-narrow:{grp}'}

        # Align group together using WhisperX
        refs = [zh_spoken_text(key, n, verse_by_num[n]['text']) for n in grp]
        combined_text = ''.join(refs)
        aligned = align(
            [{'start': low, 'end': high, 'text': combined_text}],
            engine.model, engine.metadata, audio, engine.device,
            interpolate_method='nearest', return_char_alignments=False,
        )
        all_words = json.loads(json.dumps([w for seg in aligned['segments'] for w in seg['words']]))
        norm_all = _norm_words(all_words)
        expected_chars = [len(normalized(r)) for r in refs]
        if len(norm_all) != sum(expected_chars):
            return {'key': key, 'fixed': False, 'reason': f'word-count-mismatch:{grp}'}

        # Partition aligned words back to each verse in group
        part_words = {}
        pos = 0
        for n, cnt in zip(grp, expected_chars):
            part_words[n] = norm_all[pos:pos + cnt]
            pos += cnt

        # Compute exact PCM-verified pause boundaries for each verse in group
        new_cues_grp = {}
        for j, n in enumerate(grp):
            ws = part_words[n]
            ref = refs[j]
            ok, mean = _check_words_valid(ws, ref, low, high)
            if not ok or mean < ZH_RECOVERY_POLICY['minimumMeanScore']:
                return {'key': key, 'fixed': False, 'reason': f'low-score:{n}:{mean:.2f}'}

            core_s = float(ws[0]['start'])
            core_e = float(ws[-1]['end'])

            # Extend core_s / core_e to encompass the full VAD speech segment containing edge words if truncated slightly
            for s0, s1 in speech_segs:
                if s0 <= core_s <= s1 and core_s - s0 <= 0.35:
                    core_s = max(low, s0)
                if s0 <= core_e <= s1 and s1 - core_e <= 0.35:
                    core_e = min(high, s1)

            # Determine safe head cut
            if j == 0:
                if prev_num is not None and prev_num in cues:
                    prev_w = _norm_words(checks[prev_num]['alignedWords'])
                    prev_ce = float(prev_w[-1]['end']) if prev_w else float(cues[prev_num]['end'])
                    # Search quietest cut between prev_core_end and core_s
                    h_low = max(prev_ce + 0.01, float(cues[prev_num]['end']) - 0.12)
                    h_high = max(h_low + 0.02, core_s)
                    h_cut, h_samp, h_rms = find_quietest_cut(pcm, h_low, h_high, target_sec=max(h_low, core_s - 0.05))
                    # Trim previous cue end if needed so there is zero overlap
                    if cues[prev_num]['end'] > h_cut:
                        if h_cut <= prev_ce:
                            return {'key': key, 'fixed': False, 'reason': f'head-overlap:{n}'}
                        cues[prev_num]['end'] = h_cut
                else:
                    h_low = max(0.0, core_s - 0.20)
                    h_high = max(h_low + 0.02, core_s)
                    h_cut, h_samp, h_rms = find_quietest_cut(pcm, h_low, h_high, target_sec=max(0.0, core_s - 0.05))
            else:
                prev_n = grp[j - 1]
                h_cut = new_cues_grp[prev_n]['end']
                h_samp = None
                h_rms = None

            # Determine safe tail cut
            if j + 1 < len(grp):
                nxt_ws = part_words[grp[j + 1]]
                nxt_cs = float(nxt_ws[0]['start'])
                t_low = core_e
                t_high = max(t_low + 0.02, nxt_cs)
                t_cut, t_samp, t_rms = find_quietest_cut(pcm, t_low, t_high, target_sec=(t_low + t_high) / 2)
            else:
                if next_num is not None and next_num in cues:
                    nxt_w = _norm_words(checks[next_num]['alignedWords'])
                    nxt_cs = float(nxt_w[0]['start']) if nxt_w else float(cues[next_num]['start'])
                    t_low = core_e
                    t_high = min(nxt_cs - 0.01, float(cues[next_num]['start']) + 0.12)
                    if t_high < t_low + 0.02:
                        t_high = max(t_low + 0.02, nxt_cs)
                    t_cut, t_samp, t_rms = find_quietest_cut(pcm, t_low, t_high, target_sec=min(t_high, core_e + 0.06))
                    if cues[next_num]['start'] < t_cut:
                        if t_cut >= nxt_cs:
                            return {'key': key, 'fixed': False, 'reason': f'tail-overlap:{n}'}
                        cues[next_num]['start'] = t_cut
                else:
                    t_low = core_e
                    t_high = min(duration, core_e + 0.20)
                    t_cut, t_samp, t_rms = find_quietest_cut(pcm, t_low, t_high, target_sec=min(duration, core_e + 0.08))

            vs0 = max(0, round(h_cut * sr))
            vs1 = min(len(pcm), round(t_cut * sr))
            vrms = rms(pcm, vs0, vs1) if vs1 > vs0 else 0.0
            new_cues_grp[n] = {'verse': n, 'text': verse_by_num[n]['text'], 'start': h_cut, 'end': t_cut}
            cues[n] = new_cues_grp[n]
            checks[n] = {
                **checks.get(n, {}),
                'verse': n,
                'text': verse_by_num[n]['text'],
                'spokenText': ref,
                'meanAlignmentScore': round(mean, 4),
                'wordCount': len(ws),
                'timedWordCount': len(ws),
                'alignedWords': ws,
                'searchRange': [round(low, 3), round(high, 3)],
                'boundaryVerified': True,
                'boundaryEvidence': {'passed': True, 'reasons': [], 'meanAlignmentScore': round(mean, 4),
                                     'acousticCore': [round(core_s, 3), round(core_e, 3)]},
            }
            proof = {
                'verse': n,
                'spokenText': ref,
                'verseSamples': [vs0, vs1],
                'verseRms': vrms,
                'headPause': {'samples': h_samp, 'rms': h_rms} if h_samp is not None else None,
                'tailPause': {'samples': t_samp, 'rms': t_rms} if t_samp is not None else None,
            }
            verse_proofs.append(proof)

    final_cues = [cues[v['number']] for v in spoken_verses if v['number'] in cues]
    final_checks = [checks[v['number']] for v in spoken_verses if v['number'] in checks]

    # Trailing mastering echo verification (check silence dip right after final cue end)
    trailing_proof = None
    if key in VERIFIED_TRAILING_ECHO_KEYS and final_cues:
        last_end = final_cues[-1]['end']
        s_cut, s_samp, s_rms = find_quietest_cut(pcm, last_end, min(duration, last_end + 0.25))
        trailing_proof = {
            'lastCueEnd': last_end,
            'duration': duration,
            'silenceSamples': s_samp,
            'silenceRms': s_rms,
            'note': 'Verified post-verse silence dip before mastering tail echo',
        }

    verified_heading = None
    if key in VERIFIED_HEADING_KEYS:
        verified_heading = {
            'key': key,
            'note': 'Verified spoken Chinese book heading before verse 1',
        }

    # Clear unclaimed gaps that are now inside verified cues or explicitly proven
    rev = {
        'policy': ZH_RECOVERY_POLICY,
        'sourceAudioSha256': receipt['sha256'],
        'sourceFingerprint': original['fingerprint'],
        'sourceRecipe': original['qualityRecipe'],
        'verseProofs': verse_proofs,
        'trailingEchoProof': trailing_proof,
        'verifiedHeadingGap': verified_heading,
        'recoveredAt': datetime.now(timezone.utc).isoformat(),
    }
    rev['id'] = digest(rev)

    text_sha = hashlib.sha256(
        json.dumps(verses, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    result.update(
        cues=final_cues,
        checks=final_checks,
        issues=[],
        accepted=True,
        qualityRecipe=ZH_BOUNDARY_RECOVERY_RECIPE,
        recognizer=BOUNDARY_RECOGNIZER,
        recognizerRevision=original.get('recognizerRevision'),
        fingerprint=site_fingerprint(receipt['sha256'], text_sha, 'zh', ZH_BOUNDARY_RECOVERY_RECIPE, BOUNDARY_RECOGNIZER),
        zhBoundaryRecovery=rev,
        boundarySourceVerses=verses,
        expectedVerseNumbers=[v['number'] for v in verses],
        textSha256=text_sha,
    )
    if missing:
        result['missingVerses'] = [{'verse': n, 'reason': 'not-narrated-in-source'} for n in sorted(missing)]
    else:
        result.pop('missingVerses', None)
    # Remove incompatible prior review keys
    for stale in ('acousticGapReview', 'gapReview', 'spokenProjection', 'caseReviewPolicy',
                  'caseBaseRecipe', 'caseReview', 'jointAlignments', 'boundaryContextReview',
                  'confirmedCoverage'):
        result.pop(stale, None)
    for chk in result['checks']:
        chk.pop('jointProofId', None)
        chk.pop('jointClipRange', None)

    if not verified_zh_recovery_artifact(result):
        return {'key': key, 'fixed': False, 'reason': 'artifact-verification-failed'}
    if not verify_zh_recovery_media(result, source):
        return {'key': key, 'fixed': False, 'reason': 'media-verification-failed'}

    backup = snapshot / 'alignment-before-zh-recovery' / path.name
    if not backup.exists():
        write_json(backup, original)
    SiteAligner.materialize(engine, result, receipt, verses, source)
    write_json(path, result)
    return {'key': key, 'fixed': True, 'missingVerses': missing, 'recoveredVerses': [p['verse'] for p in verse_proofs]}
