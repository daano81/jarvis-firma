// Strona salonu: treść z /api/firma (dane z firma.json) + okienko czatu z recepcjonistką AI.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const DNI = [["pon", "Poniedziałek"], ["wt", "Wtorek"], ["sr", "Środa"], ["czw", "Czwartek"], ["pt", "Piątek"], ["sob", "Sobota"], ["nd", "Niedziela"]];
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // ---------- treść strony z danych firmy
  fetch("/api/firma").then(r => r.json()).then(f => {
    $$("[data-f]").forEach(e => { if (f[e.dataset.f]) e.textContent = f[e.dataset.f]; });
    document.title = `${f.nazwa} – ${f.branza} (DEMO)`;
    const tel = f.telefon.replace(/\s/g, "");
    $$("[data-tel]").forEach(a => { a.href = "tel:" + tel; if (!a.textContent.trim()) a.textContent = f.telefon; });
    const mail = $("#mail"); mail.href = "mailto:" + f.email; mail.textContent = f.email;
    $("#mapa").href = f.mapa_url;
    const lista = $("#lista-uslug");
    f.uslugi.forEach(u => {
      const k = el("article", "usluga");
      k.append(el("h3", null, u.nazwa), el("p", null, u.opis || ""));
      const dol = el("div", "usluga-dol");
      const lewa = el("div");
      lewa.append(el("div", "cena", (u.cena_od ? "od " : "") + u.cena + " zł"), el("div", "czas", "ok. " + u.czas + " min"));
      const b = el("button", null, "Umów");
      b.addEventListener("click", () => otworz("Chcę się umówić: " + u.nazwa));
      dol.append(lewa, b); k.append(dol); lista.append(k);
    });
    const tab = $("#tabela-godzin"), dzis = (new Date().getDay() + 6) % 7;
    DNI.forEach(([k, n], i) => {
      const tr = el("tr", i === dzis ? "dzis" : ""); const g = f.godziny[k];
      tr.append(el("td", null, n), el("td", null, g ? `${g[0]} – ${g[1]}` : "nieczynne")); tab.append(tr);
    });
    const teraz = new Date(); teraz.setHours(0, 0, 0, 0);
    const zamk = (f.dni_zamkniete || []).map(d => new Date(d + "T00:00")).filter(d => d >= teraz && d - teraz < 60 * 864e5)
      .map(d => d.toLocaleDateString("pl-PL", { day: "numeric", month: "long" }));
    if (zamk.length) $("#dni-zamkniete").textContent = "Wyjątkowo nieczynne: " + zamk.join(", ") + ".";
    const info = t => (f.informacje || []).find(i => i.temat === t);
    if (info("Dojazd")) $("#opis-dojazdu").textContent = info("Dojazd").tresc;
    if (info("Parking")) $("#opis-parkingu").textContent = info("Parking").tresc;
    const op = $("#opinie");
    (f.opinie_na_stronie || []).forEach(o => {
      const q = el("figure", "opinia");
      q.append(el("div", "gw", "★".repeat(o.gwiazdki || 5)), el("p", null, "„" + o.tekst + "”"), el("footer", null, "— " + o.autor + " (opinia przykładowa)"));
      op.append(q);
    });
  }).catch(() => {});
  $("#rok").textContent = new Date().getFullYear();

  // ---------- czat
  const okno = $("#czat"), lista = $("#czat-wiadomosci"), forma = $("#czat-forma"), pole = $("#czat-pole"), przycisk = $("#czat-otworz");
  let sesja = sessionStorage.getItem("salon-sesja");
  if (!sesja) {
    sesja = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("salon-sesja", sesja);
  }
  let zaczete = false, zajety = false;

  function przewin() { lista.scrollTop = lista.scrollHeight; }
  function dodaj(tekst, kto) { const d = el("div", "w " + (kto === "k" ? "w-k" : "w-a"), tekst); lista.append(d); przewin(); return d; }
  function chipy(lista_) {
    $$(".chipy", lista).forEach(c => c.remove());
    if (!lista_ || !lista_.length) return;
    const box = el("div", "chipy");
    lista_.forEach(t => { const b = el("button", null, t); b.type = "button"; b.addEventListener("click", () => wyslij(t)); box.append(b); });
    lista.append(box); przewin();
  }
  async function api(dane) {
    const r = await fetch("/api/czat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sesja, ...dane }) });
    const j = await r.json().catch(() => ({}));
    if (!j.odpowiedz) throw new Error(j.blad || "błąd");
    return j;
  }
  async function wyslij(tekst) {
    tekst = (tekst || "").trim();
    if (!tekst || zajety) return;
    zajety = true; forma.querySelector("button").disabled = true;
    chipy(null); dodaj(tekst, "k"); pole.value = "";
    const p = el("div", "w w-a pisze"); p.append(el("i"), el("i"), el("i")); lista.append(p); przewin();
    // model po przerwie wczytuje się kilkanaście–kilkadziesiąt sekund – dajemy znać, że odpowiedź będzie
    const dluzej = setTimeout(() => { p.className = "w w-a"; p.textContent = "Chwilę myślę, zaraz odpowiem…"; przewin(); }, 5000);
    try {
      let j = await api({ tekst });
      for (let i = 0; j.czekaj && i < 6; i++) j = await api({ tekst });   // model się wczytuje – dopytujemy o tę samą odpowiedź
      p.remove(); dodaj(j.odpowiedz, "a"); chipy(j.przyciski);
    } catch (e) {
      p.remove(); dodaj("Przepraszam, nie udało się połączyć. Spróbuj ponownie za chwilę.", "a");
    } finally {
      clearTimeout(dluzej);
      zajety = false; forma.querySelector("button").disabled = false;
      if (matchMedia("(min-width:521px)").matches) pole.focus();
    }
  }
  async function otworz(pierwsza) {
    okno.hidden = false; przycisk.hidden = true; przycisk.setAttribute("aria-expanded", "true");
    if (!zaczete) {
      zaczete = true;
      try { const j = await api({ start: true }); dodaj(j.odpowiedz, "a"); if (!pierwsza) chipy(j.przyciski); }
      catch (e) { dodaj("Dzień dobry! W czym mogę pomóc?", "a"); }
    }
    if (pierwsza) wyslij(pierwsza);
    else if (matchMedia("(min-width:521px)").matches) pole.focus();
  }
  function zamknij() { okno.hidden = true; przycisk.hidden = false; przycisk.setAttribute("aria-expanded", "false"); przycisk.focus(); }

  przycisk.addEventListener("click", () => otworz());
  $("#czat-zamknij").addEventListener("click", zamknij);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !okno.hidden) zamknij(); });
  forma.addEventListener("submit", e => { e.preventDefault(); wyslij(pole.value); });
  $$("[data-czat]").forEach(b => b.addEventListener("click", () => otworz(b.dataset.czat)));
})();
