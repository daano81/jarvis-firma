"""Powiadomienia: właściciel (Telegram przez n8n) i klient (demo / SMS).

JEDYNE miejsce, w którym wysyłamy coś na zewnątrz. Każda wysyłka jest też
zapisywana w tabeli `wyslane` (do podglądu i testów).
"""
import json
import logging
import os
import urllib.parse
import urllib.request

log = logging.getLogger("salon")

POWIADOM_URL = os.environ.get("POWIADOM_URL", "http://n8n:5678/webhook/salon-demo-powiadom")
POWIADOM_KLUCZ = os.environ.get("POWIADOM_KLUCZ", "")
# POWIADOMIENIA=0 -> nic nie wychodzi na zewnątrz, tylko zapis w bazie (tryb testowy).
WLACZONE = os.environ.get("POWIADOMIENIA", "1") == "1"

# ---------------------------------------------------------------------------
# SMS (SMSAPI.pl) – MIEJSCE NA PŁATNE SMS-Y. NA RAZIE WYŁĄCZONE.
# Żeby włączyć u klienta:
#   1) konto na smsapi.pl, token OAuth z uprawnieniem "SMS",
#   2) w pliku env instancji: SMSAPI_TOKEN=... oraz SMS_WLACZONE=1 (opcjonalnie SMS_NADAWCA=NazwaFirmy),
#   3) w firma.json: "powiadomienia": {"kanal_klienta": "sms"}.
# Koszt: ok. 0,10–0,17 zł za SMS (płaci klient/abonament).
# ---------------------------------------------------------------------------
SMS_WLACZONE = os.environ.get("SMS_WLACZONE", "0") == "1"
SMSAPI_TOKEN = os.environ.get("SMSAPI_TOKEN", "")
SMS_NADAWCA = os.environ.get("SMS_NADAWCA", "")


def wyslij_sms(numer: str, tresc: str) -> bool:
    """Wysyła SMS przez SMSAPI.pl. Zwraca True gdy wysłano. (Nietestowane na żywo – brak konta.)"""
    if not (SMS_WLACZONE and SMSAPI_TOKEN):
        log.info("SMS wyłączony – nie wysyłam (numer %s***)", numer[:5])
        return False
    dane = {"to": numer, "message": tresc, "format": "json", "encoding": "utf-8"}
    if SMS_NADAWCA:
        dane["from"] = SMS_NADAWCA
    req = urllib.request.Request(
        "https://api.smsapi.pl/sms.do",
        data=urllib.parse.urlencode(dane).encode(),
        headers={"Authorization": "Bearer " + SMSAPI_TOKEN},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            odp = json.load(r)
        return "error" not in odp
    except Exception as e:  # noqa: BLE001
        log.warning("SMS błąd: %s", e)
        return False


def telegram_wlasciciel(tekst: str) -> bool:
    """Wiadomość do właściciela na Telegram (workflow n8n „Salon demo – powiadomienia”)."""
    if not WLACZONE:
        log.info("powiadomienia wyłączone (POWIADOMIENIA=0) – zapis tylko w bazie")
        return False
    req = urllib.request.Request(
        POWIADOM_URL,
        data=json.dumps({"tekst": tekst}).encode(),
        headers={"Content-Type": "application/json", "X-Salon-Klucz": POWIADOM_KLUCZ},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return 200 <= r.status < 300
    except Exception as e:  # noqa: BLE001
        log.warning("Telegram (n8n) błąd: %s", e)
        return False


def do_klienta(kanal: str, kontakt: str, tresc: str) -> tuple[bool, str]:
    """Wiadomość do klienta. Zwraca (czy_wyslano, nazwa_kanalu).

    kanal = "demo": trafia do właściciela na Telegram z dopiskiem, co dostałby klient.
    kanal = "sms":  SMSAPI (tylko gdy kontakt to telefon i SMS włączony).
    """
    if kanal == "sms" and kontakt.startswith("+"):
        return wyslij_sms(kontakt, tresc), "sms"
    return telegram_wlasciciel(f"💬 SMS do: {ladny_numer(kontakt)}\n\n{tresc}\n\n(demo – tę wiadomość dostałby klient)"), "demo-telegram"


def ladny_numer(kontakt: str) -> str:
    """+48600000000 -> +48 600 000 000 (e-mail bez zmian)."""
    if kontakt.startswith("+48") and len(kontakt) == 12 and kontakt[1:].isdigit():
        n = kontakt[3:]
        return f"+48 {n[:3]} {n[3:6]} {n[6:]}"
    return kontakt
