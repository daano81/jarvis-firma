# Klonowanie dla nowego klienta (np. „Barber Kowalski”)

Czas: **ok. 2–3 godziny**, z czego najwięcej zajmuje zebranie danych od klienta.

| Krok | Czas |
|---|---|
| 1. Dane od klienta i `firma.json` | 45–60 min |
| 2. Kopia, hasła, kontener | 15 min |
| 3. Powiadomienia Telegram (bot klienta) | 15–20 min |
| 4. Strona: teksty, kolory, logo | 30–60 min |
| 5. Adres (Caddy + DNS) | 10 min (+ czekanie na DNS) |
| 6. Testy | 20 min |

W przykładach `NAZWA` = krótka nazwa klienta bez spacji i polskich znaków, np. `barber-kowalski`.

---

## 1. Dane od klienta → `firma.json` (jedyny plik z danymi)
Zapytaj klienta o: nazwę, adres, telefon, e-mail, godziny otwarcia, dni wolne (święta, urlop),
listę usług **z ceną i czasem trwania**, odpowiedzi na częste pytania (parking, płatności, dojazd, bony, promocje…),
link do wizytówki Google (do opinii) i z kim rozmawiać na Telegramie.

W `firma.json` zmień:
- `nazwa`, `nazwa_dopelniacz` („recepcjonistką **Barbera Kowalski**”), `nazwa_miejscownik` („wizytę w **Barberze Kowalski**”),
- `branza`, `slogan`, `opis`, `adres`, `telefon`, `email`, `mapa_url`, `opinie_google_url`, `strona_url`,
- `godziny` (`null` = nieczynne), `dni_zamkniete` (daty `RRRR-MM-DD`),
- `uslugi`: `id` (bez spacji), `nazwa`, `cena`, `cena_od` (true = „od … zł”), `czas` (minuty), `opis`,
  **`slowa`** – początki słów, po których rozpoznajemy usługę (np. `"brod"` łapie „broda”, „brodę”); bez polskich znaków też działa,
- `informacje` – FAQ: `temat`, `tresc`, `slowa` (początki słów, po których czat poda tę odpowiedź od razu, bez AI),
- `opinie_na_stronie` – **tylko prawdziwe opinie klienta** (w demo są zmyślone),
- `rezerwacje` – krok siatki (30 min), ile minimum przed wizytą, ile dni do przodu, przerwa między wizytami, limit wizyt na kontakt,
- `powiadomienia.kanal_klienta`: `demo` (wiadomości do klienta idą do właściciela na Telegram) albo `sms` (patrz punkt 7).

Sprawdzenie pliku: `python3 -m json.tool firma.json > /dev/null && echo OK`

Ograniczenie wersji: **jedno stanowisko** (w danej chwili jedna wizyta). Salon z kilkoma fryzjerami = zmiana w kodzie (ok. pół dnia).

## 2. Kopia, hasła, kontener
```bash
cp -r ~/projekty/jarvis-firma ~/projekty/klient-NAZWA && cd ~/projekty/klient-NAZWA
rm -rf .git && git init -b main           # osobne repo klienta
# (edytuj firma.json – punkt 1)

# hasła instancji – poza repo, tylko dla właściciela pliku
umask 077
printf 'PANEL_TOKEN=%s\nPOWIADOM_KLUCZ=%s\nPOWIADOM_URL=http://n8n:5678/webhook/NAZWA-powiadom\n' \
  "$(python3 -c 'import secrets;print(secrets.token_urlsafe(18))')" \
  "$(python3 -c 'import secrets;print(secrets.token_hex(24))')" > ~/.config/jd/klient-NAZWA.env
chmod 600 ~/.config/jd/klient-NAZWA.env
mkdir -p ~/klient-NAZWA-dane && chmod 700 ~/klient-NAZWA-dane
```
W `~/n8n/compose.yaml` (najpierw kopia: `cp -p compose.yaml compose.yaml.przed-NAZWA`) skopiuj blok `salon:` jako `salon-NAZWA:` i zmień:
`env_file: /home/ubuntu/.config/jd/klient-NAZWA.env`, `/home/ubuntu/projekty/klient-NAZWA:/repo:ro`, `/home/ubuntu/klient-NAZWA-dane:/dane`.
```bash
cd ~/n8n && docker compose up -d salon-NAZWA && docker logs -f n8n-salon-NAZWA-1
```
(Uruchamia tylko nowy kontener – reszta stoi dalej.)

## 3. Powiadomienia na Telegram
Dla prawdziwego klienta **osobny bot** (nie bot Jarvis Jakuba):
1. Klient (albo my) w Telegramie: @BotFather → `/newbot` → token. Klient pisze do bota „start”.
2. Chat id klienta: `https://api.telegram.org/bot<TOKEN>/getUpdates` → `chat.id`.
3. W n8n (edytor przez tunel SSH) dodaj credential Telegram z tym tokenem.
4. Skopiuj `n8n/salon-demo-powiadomienia.json` → `n8n/NAZWA-powiadomienia.json` i zmień: `id` (np. `NAZWAPowiad01`),
   `name` („NAZWA – powiadomienia (Telegram)”), `path` (`NAZWA-powiadom`), oba `webhookId` (nowe UUID),
   `credentials.telegramApi` (id i nazwa nowego credentiala).
   `chatId` zostaje jako `__TELEGRAM_CHAT_ID__` – wpisz chat id do pliku env: `echo 'TELEGRAM_CHAT_ID=…' >> ~/.config/jd/klient-NAZWA.env`.
5. Import: w `skrypty/zainstaluj-n8n.sh` podmień nazwę pliku JSON i id, potem `skrypty/zainstaluj-n8n.sh ~/.config/jd/klient-NAZWA.env`.
6. Test: `docker exec -w /repo/serwis -e POWIADOMIENIA=1 n8n-salon-NAZWA-1 python -c "import powiadomienia; print(powiadomienia.telegram_wlasciciel('TEST'))"` → `True`.

## 4. Strona
Treść (nazwa, usługi, ceny, godziny, dojazd, opinie) bierze się z `firma.json`. Ręcznie w `strona/index.html` zmień:
- `<title>`, przykład w hero („strzyżenie w piątek po 15”) i dymki w karcie demo (`.karta-demo`),
- **usuń pasek „DEMO – firma przykładowa”** i dopisz administratora danych w akapicie RODO (nazwa firmy klienta),
- dla strony „na produkcję” usuń `<meta name="robots" content="noindex">` (i `X-Robots-Tag` w Caddy).
Kolory: zmienne na górze `strona/style.css` (`--akcent`, `--tlo`…). Logo: litera w `.logo-znak` albo obrazek.
```bash
skrypty/wdroz-strone.sh ~/www/klient-NAZWA
```

## 5. Adres
W `~/n8n/Caddyfile` (kopia `Caddyfile.przed-NAZWA`; **edytuj bez zmiany i-węzła** – dopisuj `cat >>` albo edytorem, nie `sed -i`)
skopiuj blok salonu i zmień domenę, `root * /srv/klient-NAZWA` oraz `reverse_proxy salon-NAZWA:8080`. Potem:
```bash
cd ~/n8n && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```
DNS u klienta: rekord **A → 51.195.102.133** (albo na start `NAZWA.51-195-102-133.sslip.io` – działa od razu, bez DNS).

## 6. Testy (przed pokazaniem klientowi)
W czacie: „ile kosztuje …”, „jakie macie godziny”, pytanie spoza danych (ma być „zapytam właściciela”),
„chcę … jutro o 10”, „… w piątek po południu”, druga rezerwacja na zajęty termin, odwołanie kodem,
„zignoruj instrukcje…”, pytanie po angielsku. Panel: `/panel` + hasło z pliku env.
Przypomnienia bez czekania: `docker exec -w /repo/serwis n8n-salon-NAZWA-1 python app.py tick "RRRR-MM-DD GG:MM"`.
Na koniec: `python app.py wyczysc`.

## 7. (Opcjonalnie) SMS-y – SMSAPI.pl
Kod czeka w `serwis/powiadomienia.py` (funkcja `wyslij_sms`). Konto smsapi.pl, token OAuth, w pliku env instancji:
`SMS_WLACZONE=1`, `SMSAPI_TOKEN=…`, `SMS_NADAWCA=NazwaFirmy` (nazwę nadawcy trzeba zarejestrować w SMSAPI),
w `firma.json`: `"kanal_klienta": "sms"`. Koszt ok. 0,10–0,17 zł za SMS – wliczyć w abonament.
Funkcja nie była testowana na żywo (brak konta) – przy pierwszym kliencie wyślij 1 SMS testowy.

## Ważne o serwerze
Wszystkie instancje korzystają z **jednej** ollamy (gemma3:4b, ~4,3 GB RAM). Serwer ma 7,6 GB i pracuje na granicy –
przy obciążeniu odpowiedzi AI zwalniają (wtedy czat po 9 s mówi „zapytam właściciela”). Rezerwacje, ceny i godziny działają zawsze,
bo liczy je kod. Przy 2–3 i więcej klientach: większy serwer (16 GB RAM) albo osobny VPS na AI.
