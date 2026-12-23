# Jarvis dla firm – recepcjonista AI dla małej firmy

Wirtualna recepcjonistka dla salonu fryzjerskiego (demo: **Salon Aurora**). Odpowiada klientom na stronie,
**umawia wizyty z prawdziwego grafiku**, powiadamia właściciela na Telegram, przypomina klientowi o wizycie
i prosi o opinię w Google. Działa w całości na własnym serwerze – model AI uruchamiany lokalnie, bez płatnych API.

- **Demo na żywo:** https://salon.51-195-102-133.sslip.io (czat w prawym dolnym rogu)
- **Film z działania (ok. 1,5 min):** _link do uzupełnienia_
- Autor: Jakub Danek · JD Studio

| Strona salonu | Czat: cena i „nie zmyślam” | Panel właściciela |
|---|---|---|
| ![Strona salonu](docs/strona.png) | ![Czat](docs/czat.png) | ![Tryb prezentacji w panelu](docs/panel-tryb-prezentacji.png) |

## Dla kogo
Małe firmy usługowe, które umawiają klientów na godziny: salony fryzjerskie i kosmetyczne, barberzy, gabinety,
warsztaty. Właściciel nie odbiera telefonu w trakcie pracy – recepcjonista AI odpowiada za niego 24/7.

## Co robi
- **Odpowiada na pytania** o usługi, ceny, czas trwania, godziny otwarcia, dojazd, parking i płatności – wprost z danych firmy.
- **Nie zmyśla:** gdy pytanie wykracza poza dane (np. „czy robicie fryzury ślubne?”), mówi „zapytam właściciela”,
  zbiera kontakt i przekazuje pytanie właścicielowi.
- **Umawia wizyty:** rozumie „we wtorek rano”, „jutro po 15”, „w sobotę”; proponuje wolne godziny z grafiku,
  zbiera imię i telefon, prosi o potwierdzenie i daje kod wizyty.
- **Odwołuje wizyty** po kodzie (klient w czacie albo właściciel w panelu – klient dostaje informację).
- **Powiadamia właściciela na Telegram** o nowej wizycie, odwołaniu i pytaniu, na które nie znał odpowiedzi.
- **Przypomnienie 24 h przed wizytą** i **prośba o opinię w Google 2 h po wizycie** – automatycznie.
- **Panel właściciela** (`/panel`, chroniony hasłem): grafik na najbliższe dni otwarte lub 7 dni, odwoływanie,
  historia powiadomień i **tryb prezentacji** – wyślij przypomnienie / prośbę o opinię od razu, z podglądem SMS-a.
- **Blokada podwójnych rezerwacji:** zapis atomowy w bazie – dwie osoby nie zajmą tego samego terminu.
- **Kalendarz firmy:** godziny otwarcia, dni wolne i święta, przerwy między wizytami, „najwcześniej za 60 min”.
- **Polski i angielski** – język rozpoznawany automatycznie.
- **Kopia dla nowej firmy w ok. godzinę:** wszystkie dane firmy są w jednym pliku `firma.json` (patrz `KLONOWANIE.md`).

## Jak to działa
```
 Klient (telefon / komputer)
        │  strona + okienko czatu (HTML/JS)
        ▼
 Caddy (HTTPS) ──► serwis salonu (Python, SQLite)
                      │
                      ├─ KOD: daty, wolne terminy, zapis, odwołania, limity      ◄── firma.json (dane firmy)
                      ├─ KOD: typowe pytania (cena, godziny, dojazd…) z danych
                      └─ AI (ollama, gemma3:4b, lokalnie): rozumie trudniejsze pytania;
                         bezpiecznik odrzuca odpowiedzi spoza danych → „zapytam właściciela”;
                         model wczytuje się dopiero, gdy klient otworzy czat, i po 5 min bez pytań zwalnia pamięć
                      │
                      ▼
                 n8n (workflow „powiadomienia”) ──► Telegram właściciela
                                                   (+ miejsce na SMS do klienta – SMSAPI.pl, wyłączone w demo)
```
Zasada: **model językowy tylko rozumie wiadomość i odpowiada z danych firmy. Terminy liczy i zapisuje kod** –
AI nie ma żadnej władzy nad grafikiem, więc nie da się go „namówić” do zrobienia rezerwacji ani zmiany cen.

## Bezpieczeństwo i RODO
- AI działa na własnym serwerze – rozmowy nie trafiają do zewnętrznych firm.
- Dane klientów tylko w bazie na serwerze; wizyty kasowane automatycznie 30 dni po terminie; w logach bez treści rozmów.
- Limity: 30 wiadomości / 10 min na IP, 60 / h na rozmowę, 400 znaków na wiadomość, 4 rezerwacje / dobę na IP,
  3 przyszłe wizyty na jeden kontakt.
- Ochrona przed prompt injection: wiadomość klienta to tylko dane (znaczniki szablonu są wycinane),
  próby „zignoruj instrukcje” dostają stałą odpowiedź.
- Panel: hasło w nagłówku (Bearer), 10 błędnych prób / 10 min → blokada. Hasła i klucze tylko w pliku env poza repo.

## Technologie
Python 3 (sama biblioteka standardowa) · SQLite · ollama + gemma3:4b · n8n · Telegram Bot API ·
Caddy (HTTPS) · Docker Compose · HTML/CSS/JavaScript bez frameworków · Playwright (film i zrzuty).

## Struktura
- `firma.json` – **jedyny plik z danymi firmy** (usługi, ceny, czasy, godziny, dni wolne, FAQ, link do opinii).
- `serwis/app.py` – serwis: czat, rezerwacje, panel API, harmonogram (przypomnienia, opinie, sprzątanie, wizyty przykładowe).
- `serwis/powiadomienia.py` – jedyne miejsce wysyłki na zewnątrz (Telegram przez n8n, SMS – wyłączony).
- `n8n/salon-demo-powiadomienia.json` – workflow n8n (chat id i klucz wstawiane przy imporcie z pliku env).
- `strona/` – strona salonu, czat (`czat.js`) i panel właściciela (`panel.html`, `panel.js`).
- `testy/` – testy automatyczne, `skrypty/` – wdrożenie strony i workflow, `docs/` – zrzuty ekranu.

## Uruchomienie
```bash
# serwis (kontener „salon” w docker compose, kod montowany tylko do odczytu)
cd ~/n8n && docker compose up -d salon          # po zmianie kodu: docker compose restart salon
docker logs -f n8n-salon-1                      # co się dzieje
skrypty/wdroz-strone.sh                         # strona/ -> katalog serwowany przez Caddy
skrypty/zainstaluj-n8n.sh                       # import workflow powiadomień do n8n
```
Zmienne (plik env poza repo): `PANEL_TOKEN`, `POWIADOM_KLUCZ`, `POWIADOM_URL`, `TELEGRAM_CHAT_ID`.
`firma.json` serwis wczytuje sam po zmianie (bez restartu).

Przydatne:
```bash
docker exec -w /repo/serwis n8n-salon-1 python app.py tick "2026-12-22 10:00"   # test przypomnień z „udawanym” czasem
docker exec -w /repo/serwis n8n-salon-1 python app.py przyklady                 # odśwież wizyty przykładowe
docker exec -w /repo/serwis n8n-salon-1 python app.py wyczysc                   # usuń wszystkie wizyty
```
Tryb demo (`"demo_przyklady": true` w `firma.json`): przy starcie i raz dziennie serwis odświeża 4 wizyty przykładowe
na najbliższe 2 dni otwarte (w niedzielę i święta – kolejne dni otwarte), więc panel nigdy nie jest pusty.

## Testy
```bash
python3 -m unittest discover -s testy -v
```
Testy działają bez modelu AI i bez wysyłek: rozpoznawanie dat („w sobotę” po zamknięciu = następny tydzień, święta),
pytania spoza danych → „zapytam właściciela”, odpowiedzi z danych, odświeżanie wizyt przykładowych
(niedziela, Wigilia, krótka sobota, brak nakładania na prawdziwe wizyty) i tryb prezentacji (ta sama treść co automat).

Nowy klient: patrz **KLONOWANIE.md**.
