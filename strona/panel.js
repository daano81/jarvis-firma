// Panel właściciela: lista wizyt (najbliższe dni otwarte lub 7 dni), odwoływanie i tryb prezentacji (wyślij teraz). Hasło trzymamy tylko w sessionStorage.
(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const DNI = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
  let token = sessionStorage.getItem("salon-panel") || "", dni = 2;

  async function api(sciezka, opcje = {}) {
    const r = await fetch(sciezka, { ...opcje, headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" } });
    if (r.status === 401 || r.status === 429) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.blad || "Brak dostępu"), { auth: true }); }
    if (!r.ok) throw new Error("Błąd serwera");
    return r.json();
  }
  function pokazLogowanie(blad) {
    $("#ekran-grafiku").hidden = true; $("#ekran-logowania").hidden = false;
    $("#blad-logowania").textContent = blad || ""; $("#haslo").focus();
  }
  async function wczytaj(cicho) {
    try {
      const d = await api("/api/panel/wizyty?dni=" + dni);
      $("#ekran-logowania").hidden = true; $("#ekran-grafiku").hidden = false;
      rysuj(d);
    } catch (e) {
      if (e.auth) { sessionStorage.removeItem("salon-panel"); token = ""; pokazLogowanie(e.message); }
      else if (!cicho) $("#grafik").textContent = "Nie udało się wczytać grafiku. Spróbuj odświeżyć.";
    }
  }
  const SKR = ["nd", "pon", "wt", "śr", "czw", "pt", "sob"];
  const krotko = iso => { const dd = new Date(iso + "T00:00"); return `${SKR[dd.getDay()]} ${dd.getDate()}.${String(dd.getMonth() + 1).padStart(2, "0")}`; };
  const numer = k => /^\+48\d{9}$/.test(k) ? `+48 ${k.slice(3, 6)} ${k.slice(6, 9)} ${k.slice(9)}` : k;
  let wizytyPokaz = [], wybrana = null, rodzaj = "przypomnienie";

  function rysujPokaz() {
    const sel = $("#pokaz-wizyta"), poprz = wybrana;
    sel.textContent = "";
    wizytyPokaz.forEach(w => { const o = el("option", null, `${krotko(w.start.slice(0, 10))} ${w.start.slice(11)} · ${w.imie} · ${w.usluga}`); o.value = w.id; sel.append(o); });
    const prawdziwe = wizytyPokaz.filter(w => w.zrodlo !== "przyklad").sort((a, b) => b.id - a.id);
    wybrana = wizytyPokaz.some(w => w.id === poprz) ? poprz : (prawdziwe[0] || wizytyPokaz[0] || {}).id ?? null;
    if (wybrana != null) sel.value = wybrana;
    $("#tryb-prezentacji").hidden = !wizytyPokaz.length;
    pokazPodglad();
  }
  function pokazPodglad() {
    const w = wizytyPokaz.find(x => x.id === wybrana);
    $("#pokaz-numer").textContent = w ? numer(w.kontakt) : "";
    $("#pokaz-tresc").textContent = w ? w.podglad[rodzaj] : "";
    document.querySelectorAll("[data-podglad]").forEach(b => b.setAttribute("aria-pressed", b.dataset.podglad === rodzaj));
  }
  async function wyslijTeraz(typ, b) {
    rodzaj = typ; pokazPodglad();
    const stan = $("#pokaz-stan"); stan.className = "stan"; stan.textContent = "Wysyłam…"; b.disabled = true;
    try {
      const j = await api("/api/panel/wyslij-teraz", { method: "POST", body: JSON.stringify({ id: wybrana, typ }) });
      stan.textContent = j.ok ? "✓ Wysłano – klient dostałby tego SMS-a (w demo: Telegram właściciela)." : "Nie udało się wysłać (powiadomienia wyłączone?).";
      if (!j.ok) stan.className = "stan zle";
    } catch (e) { stan.className = "stan zle"; stan.textContent = e.message; }
    b.disabled = false; wczytaj(true);
  }
  $("#pokaz-wizyta").addEventListener("change", e => { wybrana = +e.target.value; $("#pokaz-stan").textContent = ""; pokazPodglad(); });
  document.querySelectorAll("[data-podglad]").forEach(b => b.addEventListener("click", () => { rodzaj = b.dataset.podglad; pokazPodglad(); }));
  $("#wyslij-przypomnienie").addEventListener("click", e => wyslijTeraz("przypomnienie", e.currentTarget));
  $("#wyslij-opinie").addEventListener("click", e => wyslijTeraz("opinia", e.currentTarget));

  function rysuj(d) {
    const g = $("#grafik"); g.textContent = "";
    const dzisIso = d.teraz.split(" ")[0];
    const jutro = new Date(dzisIso + "T00:00"); jutro.setDate(jutro.getDate() + 1);
    const jutroIso = jutro.getFullYear() + "-" + String(jutro.getMonth() + 1).padStart(2, "0") + "-" + String(jutro.getDate()).padStart(2, "0");
    d.dni.forEach(dz => {
      const iso = dz.data, dd = new Date(iso + "T00:00");
      const nazwa = DNI[dd.getDay()];
      const h = el("div", "dzien", iso === dzisIso ? "Dziś" : iso === jutroIso ? "Jutro" : nazwa[0].toUpperCase() + nazwa.slice(1));
      h.append(el("small", null, (iso === dzisIso || iso === jutroIso ? nazwa + ", " : "") + `${dd.getDate()}.${String(dd.getMonth() + 1).padStart(2, "0")}`));
      g.append(h);
      const wiz = d.wizyty.filter(w => w.start.startsWith(iso));
      if (!wiz.length) { g.append(el("div", "pusto", dz.zamkniete ? "Salon zamknięty." : "Brak wizyt.")); return; }
      wiz.forEach(w => {
        const r = el("div", "wiz" + (w.status !== "aktywna" ? " odw" : ""));
        r.append(el("div", "g", w.start.slice(11) + "–" + w.koniec.slice(11)));
        const u = el("div", "u", w.usluga + " · " + w.imie);
        if (w.status !== "aktywna") u.append(el("span", "tag", "odwołana"));
        r.append(u);
        const k = el("div", "k");
        const a = el("a", null, w.kontakt); a.href = (w.kontakt.includes("@") ? "mailto:" : "tel:") + w.kontakt;
        k.append(a, document.createTextNode(` · ${w.cena || ""} · kod ${w.kod}`));
        r.append(k);
        if (w.status === "aktywna") {
          const b = el("button", null, "Odwołaj");
          b.addEventListener("click", async () => {
            if (!confirm(`Odwołać wizytę: ${w.imie}, ${w.start.slice(11)}, ${w.usluga}?\nKlient dostanie informację.`)) return;
            b.disabled = true;
            try { await api("/api/panel/odwolaj", { method: "POST", body: JSON.stringify({ id: w.id }) }); } catch (e) { alert(e.message); }
            wczytaj();
          });
          r.append(b);
        }
        g.append(r);
      });
    });
    wizytyPokaz = d.wizyty.filter(w => w.status === "aktywna");
    rysujPokaz();
    const ul = $("#wyslane"); ul.textContent = "";
    d.wyslane.forEach(w => ul.append(el("li", null, `${w.czas} · ${w.typ} · ${w.kanal}${w.ok ? "" : " (nie wysłano)"}\n${w.tresc}`)));
    if (!d.wyslane.length) ul.append(el("li", null, "Brak."));
    $("#czas-serwera").textContent = "Stan na: " + d.teraz + ".";
  }

  $("#forma-logowania").addEventListener("submit", e => {
    e.preventDefault(); token = $("#haslo").value.trim(); sessionStorage.setItem("salon-panel", token); $("#haslo").value = ""; wczytaj();
  });
  $("#wyloguj").addEventListener("click", () => { sessionStorage.removeItem("salon-panel"); token = ""; pokazLogowanie(); });
  $("#odswiez").addEventListener("click", wczytaj);
  document.querySelectorAll("[data-dni]").forEach(b => b.addEventListener("click", () => {
    dni = +b.dataset.dni; document.querySelectorAll("[data-dni]").forEach(x => x.setAttribute("aria-pressed", x === b)); wczytaj();
  }));
  setInterval(() => { if (token && !document.hidden) wczytaj(); }, 60000);
  if (token) wczytaj(); else pokazLogowanie();
})();
