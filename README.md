# Jarvis dla firm – demo (Salon Aurora)

Recepcjonista AI dla małej firmy: strona + czat, który odpowiada na pytania o usługi, ceny, godziny i dojazd,
**umawia wizyty z prawdziwego grafiku**, powiadamia właściciela na Telegram, przypomina klientowi o wizycie
i prosi o opinię w Google. Wszystko na naszym serwerze, AI lokalnie (ollama, gemma3:4b) – zero płatnych API.

Demo: https://salon.51-195-102-133.sslip.io  (docelowo salon-demo.jdstudio.pl – potrzebny rekord DNS)
Panel właściciela: https://salon.51-195-102-133.sslip.io/panel  (hasło: `PANEL_TOKEN` w `~/.config/jd/salon-demo.env`)

## Jak to działa
- `firma.json` – **jedyny plik z danymi firmy** (nazwa, usługi, ceny, czasy, godziny, dni wolne, FAQ, link do opinii).
- `serwis/app.py` – mały serwis w Pythonie (bez dodatkowych bibliotek), kontener `salon` w `~/n8n/compose.yaml`:
  - rozpoznaje intencję (rezerwacja / odwołanie / pytanie) – najpierw regułami, potem modelem,
  - **daty, wolne terminy i zapis liczy kod** (SQLite, zapis atomowy – dwie osoby nie zajmą tego samego terminu),
  - typowe pytania (cena, godziny, dojazd, parking, płatności…) odpowiada wprost z `firma.json` – natychmiast i bez zmyśleń,
  - resztę pytań odpowiada model; bezpiecznik odrzuca odpowiedzi ze słowami/cenami spoza danych → „zapytam właściciela”,
  - model ma limit 9 s; gdy nie zdąży → „zapytam właściciela” (zbiera kontakt i przekazuje pytanie właścicielowi),
  - harmonogram co minutę: przypomnienie 24 h przed, prośba o opinię 2 h po, usuwanie wizyt starszych niż 30 dni.
- `serwis/powiadomienia.py` – jedyne miejsce wysyłki: Telegram właściciela (przez n8n) i **miejsce na SMS (SMSAPI.pl, wyłączone)**.
- `n8n/salon-demo-powiadomienia.json` – workflow „Salon demo – powiadomienia (Telegram)” (bot Jarvis → Jakub).
- `strona/` – strona salonu + czat (`czat.js`) + panel właściciela (`panel.html`). Treść strony czytana z `/api/firma`.

## Ochrona
- limit: 30 wiadomości / 10 min na IP, 60 / h na rozmowę, 400 znaków na wiadomość, 4 rezerwacje / dobę na IP, 3 przyszłe wizyty na kontakt,
- wiadomość klienta to tylko dane: znaczniki szablonu są wycinane, próby „zignoruj instrukcje” dostają stałą odpowiedź,
  a model i tak nie ma żadnej władzy – rezerwacje robi wyłącznie kod,
- panel: hasło w nagłówku (Bearer), 10 błędnych prób / 10 min → blokada,
- RODO: dane tylko na serwerze (`~/salon-demo-dane/salon.db`), kasowanie 30 dni po wizycie, w logach bez treści rozmów.

## Przydatne komendy
```bash
cd ~/n8n && docker compose restart salon                              # po zmianie kodu
docker logs -f n8n-salon-1                                            # co się dzieje
docker exec -w /repo/serwis n8n-salon-1 python app.py tick "2026-12-22 10:00"   # test przypomnień z „udawanym” czasem
docker exec -w /repo/serwis n8n-salon-1 python app.py wyczysc         # usuń wszystkie wizyty
docker exec -w /repo/serwis n8n-salon-1 python app.py przyklady       # dodaj 3 przykładowe wizyty
python3 -m unittest discover -s testy -v                              # testy logiki czatu (bez modelu)
skrypty/wdroz-strone.sh                                               # skopiuj strona/ do ~/www/salon-demo
```
`firma.json` serwis wczytuje sam po zmianie (bez restartu).

Nowy klient: patrz **KLONOWANIE.md**.
