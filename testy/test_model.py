"""Testy: model wczytywany tylko na żądanie. Uruchom: python3 -m unittest discover -s testy -v"""
import inspect
import json
import os
import sys
import tempfile
import time
import unittest
from unittest import mock

KATALOG = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault("BAZA", os.path.join(tempfile.mkdtemp(), "test.db"))
os.environ["POWIADOMIENIA"] = "0"
os.environ.setdefault("FIRMA", os.path.join(KATALOG, "..", "firma.json"))
sys.path.insert(0, os.path.join(KATALOG, "..", "serwis"))
import app  # noqa: E402


class TestModelNaZadanie(unittest.TestCase):
    def setUp(self):
        app._llm_ostatnio[0] = app._rozgrzewka_start[0] = 0.0
        p = mock.patch.object(app, "rozgrzej")
        self.rozgrzej = p.start()
        self.addCleanup(p.stop)

    def test_otwarcie_czatu_rozgrzewa_raz(self):
        self.assertTrue(app.rozgrzej_dla_klienta())
        self.assertFalse(app.rozgrzej_dla_klienta())   # drugi klient chwilę później
        time.sleep(0.05)
        self.rozgrzej.assert_called_once()

    def test_cieply_model_bez_rozgrzewki(self):
        app._llm_ostatnio[0] = time.time() - 60
        self.assertFalse(app.rozgrzej_dla_klienta())

    def test_po_przerwie_znow_rozgrzewa(self):
        app._llm_ostatnio[0] = app._rozgrzewka_start[0] = time.time() - app.TRZYMAJ_MODEL_S
        self.assertTrue(app.rozgrzej_dla_klienta())

    def test_harmonogram_i_start_nie_ruszaja_modelu(self):
        self.assertNotIn("rozgrzej", inspect.getsource(app.harmonogram) + inspect.getsource(app.main))

    def test_model_zwalnia_pamiec_po_5_minutach(self):
        with mock.patch.object(app.urllib.request, "urlopen") as u:
            app.ollama_generate("x", 1)
        dane = json.loads(u.call_args[0][0].data)
        self.assertEqual(dane["keep_alive"], 300)
        self.assertEqual(dane["options"]["num_ctx"], 4096)

    def test_dlugie_wczytywanie_strona_dopytuje_o_te_sama_odpowiedz(self):
        def wolny(tekst, wynik, gotowe):
            time.sleep(0.25)
            wynik["out"] = "pytanie\nOdpowiedź."
            gotowe.set()
        with mock.patch.object(app, "_model_watek", side_effect=wolny) as m, mock.patch.object(app, "LIMIT_MODELU_S", 0.15):
            with self.assertRaises(app.ModelJeszczeMysli):
                app.zapytaj_model("Pytanie po przerwie")
            self.assertEqual(app.zapytaj_model("Pytanie po przerwie"), ("pytanie", "Odpowiedź."))
            m.assert_called_once()
        self.assertEqual(app._w_toku, {})

    def test_za_dlugo_odpowiedz_zapasowa(self):
        with mock.patch.object(app, "_model_watek"), mock.patch.object(app, "LIMIT_MODELU_S", 0.01), \
                mock.patch.object(app, "LIMIT_RAZEM_S", 0):
            self.assertEqual(app.zapytaj_model("Nigdy"), ("limit_czasu", None))
        app._w_toku.clear()


if __name__ == "__main__":
    unittest.main()
