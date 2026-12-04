"""Build offline US/UK English IPA pronunciations from pinned MIT snapshots.

Sources:
- US IPA: open-dict-data/ipa-dict data/en_US.txt (MIT, derived from cmudict-ipa)
- UK IPA: JoseLlarena/Britfone britfone.main.3.0.1.csv (MIT, Standard British RP)

Only words present in the offline dictionary, curated dictionary, inflected forms,
or Scripture text are included to keep the mobile bundle compact.
"""
import argparse
import hashlib
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
US_COMMIT = "972cd67dd5f96bc5660e28070cde26e3928abcd7"
US_SHA256 = "2af6f154a5c363275f052d1f85acedef38ed185ca9745aa4314be77f6b70de67"
UK_COMMIT = "1062be14adc96c358f2087ac5449d72130c7a6f4"
UK_SHA256 = "59f197e98520856d1cc88e380beb54e4314d8712efc4d588b6778819c502d920"

WORD_RE = re.compile(r"^[a-z]+(?:['-][a-z]+)*$")


def normalize_us_ipa(raw: str, max_variants: int = 2) -> str:
    variants = []
    for part in raw.split(","):
        cleaned = part.strip().replace("ɫ", "l")
        if not cleaned:
            continue
        if not (cleaned.startswith("/") and cleaned.endswith("/")):
            cleaned = f"/{cleaned.strip('/')}/"
        if cleaned not in variants:
            variants.append(cleaned)
        if len(variants) >= max_variants:
            break
    return ", ".join(variants)


def parse_us_ipa(text: str) -> dict[str, str]:
    entries: dict[str, str] = {}
    for line in text.splitlines():
        if "\t" not in line:
            continue
        word, raw_ipa = line.split("\t", 1)
        key = word.strip().lower()
        if not WORD_RE.fullmatch(key):
            continue
        ipa = normalize_us_ipa(raw_ipa)
        if ipa and key not in entries:
            entries[key] = ipa
    return entries


def parse_uk_britfone(text: str, max_variants: int = 2) -> dict[str, str]:
    grouped: dict[str, list[str]] = {}
    for line in text.splitlines():
        if "," not in line:
            continue
        raw_word, raw_phones = line.split(",", 1)
        key = re.sub(r"\(\d+\)$", "", raw_word.strip()).lower()
        if not WORD_RE.fullmatch(key):
            continue
        phones = re.sub(r"\s+", "", raw_phones.strip())
        if not phones:
            continue
        ipa = f"/{phones}/"
        bucket = grouped.setdefault(key, [])
        if ipa not in bucket and len(bucket) < max_variants:
            bucket.append(ipa)
    return {word: ", ".join(variants) for word, variants in grouped.items()}


def build_pronunciations(
    us_map: dict[str, str],
    uk_map: dict[str, str],
    target_words: set[str],
) -> dict[str, list[str]]:
    entries: dict[str, list[str]] = {}
    for word in sorted(target_words):
        us = us_map.get(word, "")
        uk = uk_map.get(word, "")
        if us and uk:
            entries[word] = [us, uk]
        elif us:
            entries[word] = [us]
        elif uk:
            entries[word] = ["", uk]
    return entries


def collect_target_words(data_root: Path) -> set[str]:
    words: set[str] = set()
    for name in ("dictionary.json", "dictionary-offline.json"):
        path = data_root / name
        if path.exists():
            words.update(k.lower() for k in json.loads(path.read_text()).keys())
    forms_path = data_root / "dictionary-forms.json"
    if forms_path.exists():
        forms = json.loads(forms_path.read_text())
        words.update(k.lower() for k in forms.keys())
        words.update(v.lower() for v in forms.values())
    bible_path = data_root / "bible.json"
    if bible_path.exists():
        books = json.loads(bible_path.read_text())
        for book in books:
            for chapter in book["chapters"]:
                for verse in chapter:
                    for token in re.findall(
                        r"[A-Za-z]+(?:['’\-][A-Za-z]+)*", verse.get("en", "")
                    ):
                        word = token.lower().replace("’", "'")
                        if word:
                            words.add(word)
                            if word.endswith("'s"):
                                words.add(word[:-2])
    return {w for w in words if WORD_RE.fullmatch(w)}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--us-snapshot", type=Path, required=True)
    parser.add_argument("--us-license", type=Path, required=True)
    parser.add_argument("--uk-snapshot", type=Path, required=True)
    parser.add_argument("--uk-license", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, default=ROOT / "packages/content/data")
    args = parser.parse_args()

    us_bytes = args.us_snapshot.read_bytes()
    uk_bytes = args.uk_snapshot.read_bytes()
    us_sha = hashlib.sha256(us_bytes).hexdigest()
    uk_sha = hashlib.sha256(uk_bytes).hexdigest()
    if us_sha != US_SHA256:
        raise ValueError(f"US snapshot SHA-256 mismatch: {us_sha} != {US_SHA256}")
    if uk_sha != UK_SHA256:
        raise ValueError(f"UK snapshot SHA-256 mismatch: {uk_sha} != {UK_SHA256}")

    target_words = collect_target_words(args.output_root)
    us_map = parse_us_ipa(us_bytes.decode("utf-8"))
    uk_map = parse_uk_britfone(uk_bytes.decode("utf-8"))
    entries = build_pronunciations(us_map, uk_map, target_words)

    stamp = datetime.now(timezone.utc).isoformat()
    cache_dir = ROOT / "storage/resources/cache/pronunciations"
    cache_dir.mkdir(parents=True, exist_ok=True)
    for src, dest in (
        (args.us_snapshot, cache_dir / f"en_US-{us_sha[:12]}.txt"),
        (args.uk_snapshot, cache_dir / f"britfone-{uk_sha[:12]}.csv"),
    ):
        if src.resolve() != dest.resolve():
            shutil.copyfile(src, dest)

    us_count = sum(1 for row in entries.values() if row[0])
    uk_count = sum(1 for row in entries.values() if len(row) > 1 and row[1])
    metadata = {
        "importedAt": stamp,
        "entries": len(entries),
        "usEntries": us_count,
        "ukEntries": uk_count,
        "sources": [
            {
                "accent": "us",
                "name": "ipa-dict (en_US)",
                "license": "MIT",
                "licenseText": args.us_license.read_text(),
                "sourceUrl": f"https://github.com/open-dict-data/ipa-dict/blob/{US_COMMIT}/data/en_US.txt",
                "commit": US_COMMIT,
                "sha256": us_sha,
            },
            {
                "accent": "uk",
                "name": "Britfone",
                "license": "MIT",
                "licenseText": args.uk_license.read_text(),
                "sourceUrl": f"https://github.com/JoseLlarena/Britfone/blob/{UK_COMMIT}/britfone.main.3.0.1.csv",
                "commit": UK_COMMIT,
                "sha256": uk_sha,
            },
        ],
    }

    for name, value in {
        "dictionary-pronunciations.json": entries,
        "dictionary-pronunciations-license.json": metadata,
    }.items():
        target = args.output_root / name
        if target.exists():
            backup = (
                ROOT
                / "storage/resources/backups/dictionary"
                / stamp.replace(":", "-")
            )
            backup.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(target, backup / name)
        temporary = target.with_suffix(".tmp")
        temporary.write_text(
            json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n"
        )
        temporary.replace(target)

    print(
        json.dumps(
            {"entries": len(entries), "usEntries": us_count, "ukEntries": uk_count},
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
