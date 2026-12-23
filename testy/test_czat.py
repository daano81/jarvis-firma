"""Testy logiki czatu (bez modelu i bez wysyłek). Uruchom: python3 -m unittest discover -s testy -v"""
import os
import sys
import tempfile
import unittest
from datetime import date, datetime
from unittest import mock

KATALOG = os.path.dirname(os.path.abspath(__file__))
os.environ["BAZA"] = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["POWIADOMIENIA"] = "0"
os.environ["FIRMA"] = os.path.join(KATALOG, "..", "firma.json")
sys.path.insert(0, os.path.join(KATALOG, "..", "serwis"))
import app  # noqa: E402

app.baza_init()
_podmiana = mock.patch.object(app, "zapytaj_model", lambda tekst: ("pytanie", None))   # model „nie wie” – testujemy tylko kod
setUpModule, tearDownModule = _podmiana.start, _podmiana.stop
SOBOTA_PO_ZAMKNIECIU = datetime(2026, 12, 19, 23, 10)  # sobota, salon czynny do 14:00


def rozmowa(*wiadomosci):
    s = app.sesja(os.urandom(8).hex())
    odp = None
    for w in wiadomosci:
        odp = app.obsluz(s, w)
    return odp


class TestDni(unittest.TestCase):
    def setUp(self):
        app._teraz_override = SOBOTA_PO_ZAMKNIECIU

    def test_dzien_tygodnia_dzis_po_zamknieciu_to_nastepny_tydzien(self):
        d, _ = app.znajdz_date(app.norm("chcę koloryzację w sobotę rano"), SOBOTA_PO_ZAMKNIECIU.date())
        self.assertEqual(d, date(2026, 12, 26))

    def test_dzien_tygodnia_dzis_przed_zamknieciem_to_dzis(self):
        app._teraz_override = datetime(2026, 12, 19, 9, 0)
        d, _ = app.znajdz_date(app.norm("w sobotę"), date(2026, 12, 19))
        self.assertEqual(d, date(2026, 12, 19))

    def test_rezerwacja_sobota_rano_proponuje_26_12(self):
        odp, przyciski, _ = rozmowa("chcę koloryzację w sobotę rano")
        self.assertIn("26.12", odp)          # 26.12 to w firma.json dzień wolny -> czat to mówi i proponuje kolejny
        self.assertNotIn("19.12", odp)
        self.assertFalse(any("19.12" in p for p in przyciski))

    def test_dzis_po_zamknieciu(self):
        odp, _, _ = rozmowa("chcę strzyżenie męskie dziś")
        self.assertIn("Dziś salon jest już zamknięty", odp)
        self.assertIn("21.12", odp)   # najbliższy czynny dzień: poniedziałek


class TestSpozaDanych(unittest.TestCase):
    def setUp(self):
        app._teraz_override = SOBOTA_PO_ZAMKNIECIU

    def test_parking_dla_psa_to_zapytam(self):
        odp, _, sciezka = rozmowa("czy macie parking dla psa?")
        self.assertIn("zapytam właściciela", odp)
        self.assertNotIn("miejsca parkingowe", odp)

    def test_strzyzenie_psa_to_zapytam(self):
        odp, _, _ = rozmowa("ile kosztuje strzyżenie psa?")
        self.assertIn("zapytam właściciela", odp)
        self.assertNotIn("zł", odp)

    def test_zwykly_parking_nadal_z_danych(self):
        odp, _, sciezka = rozmowa("czy macie parking?")
        self.assertIn("miejsca parkingowe", odp)
        self.assertEqual(sciezka, "kod:dane")

    def test_cena_nadal_z_danych(self):
        odp, _, _ = rozmowa("ile kosztuje koloryzacja?")
        self.assertIn("250 zł", odp)

    def test_zaparkowac_samochodem(self):
        odp, _, _ = rozmowa("gdzie mogę zaparkować samochód?")
        self.assertIn("parking", odp.lower())


if __name__ == "__main__":
    unittest.main()
