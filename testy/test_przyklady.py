"""Testy: przykładowe wizyty zawsze świeże + tryb prezentacji (wyślij teraz). Uruchom: python3 -m unittest discover -s testy -v"""
import os
import sys
import tempfile
import unittest
from datetime import datetime

KATALOG = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("BAZA", os.path.join(tempfile.mkdtemp(), "test.db"))
os.environ["POWIADOMIENIA"] = "0"
os.environ.setdefault("FIRMA", os.path.join(KATALOG, "..", "firma.json"))
sys.path.insert(0, os.path.join(KATALOG, "..", "serwis"))
import app  # noqa: E402

app.baza_init()


def wizyty(zrodlo=None):
    with app.db() as c:
        q = "SELECT * FROM wizyty" + (" WHERE zrodlo=?" if zrodlo else "") + " ORDER BY start"
        return [dict(r) for r in c.execute(q, (zrodlo,) if zrodlo else ())]


class TestPrzyklady(unittest.TestCase):
    def setUp(self):
        with app.db() as c:
            c.execute("DELETE FROM wizyty")
            c.execute("DELETE FROM wyslane")

    def tearDown(self):
        app._teraz_override = None

    def sprawdz(self, teraz, oczekiwane_dni):
        app._teraz_override = teraz
        self.assertEqual(app.odswiez_przyklady(teraz), 4)
        p = wizyty("przyklad")
        self.assertEqual(len(p), 4)
        self.assertEqual(sorted({w["start"][:10] for w in p}), oczekiwane_dni)
        for w in p:  # w godzinach otwarcia
            d = datetime.strptime(w["start"], "%Y-%m-%d %H:%M").date()
            g0, g1 = app.godziny_dnia(d)
            self.assertGreaterEqual(app.na_min(w["start"][11:]), g0)
            self.assertLessEqual(app.na_min(w["koniec"][11:]), g1)
        self.assertEqual(len({w["kontakt"] for w in p}), 4)   # różne numery -> nie blokują limitu na kontakt

    def test_niedziela_to_poniedzialek_i_wtorek(self):
        self.sprawdz(datetime(2026, 12, 20, 19, 0), ["2026-12-21", "2026-12-22"])

    def test_dzien_roboczy_to_dzis_i_jutro(self):
        self.sprawdz(datetime(2026, 12, 21, 7, 0), ["2026-12-21", "2026-12-22"])

    def test_wigilia_i_swieta_to_najblizsze_dni_otwarte(self):
        # 24-26.12 dni wolne w firma.json, 27.12 niedziela
        self.sprawdz(datetime(2026, 12, 24, 8, 0), ["2026-12-28", "2026-12-29"])

    def test_sobota_krotkie_godziny(self):
        # sobota 9-14: przykłady muszą się zmieścić przed zamknięciem
        self.sprawdz(datetime(2027, 1, 2, 8, 0), ["2027-01-02", "2027-01-04"])

    def test_odswiezanie_nie_dubluje_i_usuwa_stare(self):
        app.odswiez_przyklady(datetime(2026, 12, 18, 8, 0))
        app.odswiez_przyklady(datetime(2026, 12, 21, 8, 0))
        app.odswiez_przyklady(datetime(2026, 12, 21, 8, 0))
        p = wizyty("przyklad")
        self.assertEqual(len(p), 4)
        self.assertTrue(all(w["start"] >= "2026-12-21" for w in p))

    def test_nie_rusza_prawdziwych_i_nie_naklada_sie(self):
        app._teraz_override = datetime(2026, 12, 20, 12, 0)
        u = app.usluga_po_id("strzyzenie-damskie")
        w, powod = app.zapisz_wizyte(u, datetime(2026, 12, 21, 10, 0), "Klientka", "+48600000000")
        self.assertEqual(powod, "ok")
        app.odswiez_przyklady(app._teraz_override)
        self.assertEqual(len(wizyty("czat")), 1)
        wsz = wizyty()
        for a in wsz:
            for b in wsz:
                if a["id"] < b["id"] and a["start"][:10] == b["start"][:10]:
                    self.assertTrue(a["koniec"] <= b["start"] or b["koniec"] <= a["start"], (a, b))

    def test_potrzebne_przy_starcie_i_nowym_dniu(self):
        app._przyklady_dzien[0] = None
        self.assertTrue(app.potrzebne_przyklady(datetime(2026, 12, 21, 8, 0)))
        app.odswiez_przyklady(datetime(2026, 12, 21, 8, 0))
        self.assertFalse(app.potrzebne_przyklady(datetime(2026, 12, 21, 9, 0)))
        self.assertTrue(app.potrzebne_przyklady(datetime(2026, 12, 22, 0, 1)))

    def test_panel_nigdy_pusty_w_swieta(self):
        dni = app.dni_panelu(2, datetime(2026, 12, 24).date())
        self.assertEqual([d["data"] for d in dni], ["2026-12-24", "2026-12-28", "2026-12-29"])
        self.assertTrue(dni[0]["zamkniete"])


class TestWyslijTeraz(unittest.TestCase):
    def setUp(self):
        with app.db() as c:
            c.execute("DELETE FROM wizyty")
            c.execute("DELETE FROM wyslane")
        app._teraz_override = datetime(2026, 12, 20, 12, 0)
        u = app.usluga_po_id("strzyzenie-damskie")
        self.w, _ = app.zapisz_wizyte(u, datetime(2026, 12, 22, 9, 0), "Anna", "+48600000000")

    def tearDown(self):
        app._teraz_override = None

    def test_przypomnienie_ta_sama_tresc_co_automat(self):
        ok, tresc = app.wyslij_teraz(self.w["id"], "przypomnienie")
        self.assertEqual(tresc, app.tresc_przypomnienia(self.w))
        self.assertIn("wtorek 22.12 o 09:00", tresc)
        self.assertIn(self.w["kod"], tresc)
        with app.db() as c:
            r = c.execute("SELECT typ,tresc FROM wyslane").fetchone()
            w = c.execute("SELECT przypomnienie FROM wizyty WHERE id=?", (self.w["id"],)).fetchone()
        self.assertEqual(r["typ"], "przypomnienie (pokaz)")
        self.assertEqual(r["tresc"], tresc)
        self.assertIsNone(w["przypomnienie"])   # automat nadal wyśle swoje

    def test_opinia(self):
        _, tresc = app.wyslij_teraz(self.w["id"], "opinia")
        self.assertEqual(tresc, app.tresc_opinii())

    def test_zly_typ_i_brak_wizyty(self):
        self.assertIsNone(app.wyslij_teraz(self.w["id"], "cokolwiek"))
        self.assertIsNone(app.wyslij_teraz(999999, "przypomnienie"))


if __name__ == "__main__":
    unittest.main()
