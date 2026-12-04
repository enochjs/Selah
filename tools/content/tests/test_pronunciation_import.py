import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from import_pronunciations import (
    build_pronunciations,
    normalize_us_ipa,
    parse_uk_britfone,
    parse_us_ipa,
)


class PronunciationImportTests(unittest.TestCase):
    def test_normalizes_us_ipa_dark_l_and_caps_variants(self):
        self.assertEqual(
            normalize_us_ipa("/ˌdʒiniˈɑɫədʒi/"),
            "/ˌdʒiniˈɑlədʒi/",
        )
        self.assertEqual(
            normalize_us_ipa("/ˈɹaʊt/, /ˈɹut/, /ˈɹuːt/"),
            "/ˈɹaʊt/, /ˈɹut/",
        )

    def test_parses_us_and_uk_sources_and_filters_to_target_words(self):
        us_map = parse_us_ipa(
            "genealogy\t/ˌdʒiniˈɑɫədʒi/\n"
            "schedule\t/ˈskɛdʒuɫ/, /ˈskɛdʒʊɫ/\n"
            "unused\t/ənˈjuzd/\n"
        )
        uk_map = parse_uk_britfone(
            "GENEALOGY, dʒ ˌiː n ɪ ˈæ l ə dʒ i\n"
            "SCHEDULE(1), ʃ ˈɛ dʒ uː l\n"
            "SCHEDULE(2), s k ˈɛ dʒ uː l\n"
            "SCHEDULE(3), ʃ ˈɛ d j uː l\n"
            "ONLYUK, ˈəʊ n l i\n"
        )
        entries = build_pronunciations(
            us_map, uk_map, {"genealogy", "schedule", "onlyuk", "missing"}
        )
        self.assertEqual(
            entries["genealogy"],
            ["/ˌdʒiniˈɑlədʒi/", "/dʒˌiːnɪˈælədʒi/"],
        )
        self.assertEqual(
            entries["schedule"],
            ["/ˈskɛdʒul/, /ˈskɛdʒʊl/", "/ʃˈɛdʒuːl/, /skˈɛdʒuːl/"],
        )
        self.assertEqual(entries["onlyuk"], ["", "/ˈəʊnli/"])
        self.assertNotIn("unused", entries)
        self.assertNotIn("missing", entries)
