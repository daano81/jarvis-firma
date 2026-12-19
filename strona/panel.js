// Panel właściciela: lista wizyt na dziś/jutro (lub 7 dni) i odwoływanie. Hasło trzymamy tylko w sessionStorage.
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
  async function wczytaj() {
    try {
      const d = await api("/api/panel/wizyty?dni=" + dni);
      $("#ekran-logowania").hidden = true; $("#ekran-grafiku").hidden = false;
      rysuj(d);
    } catch (e) {
      if (e.auth) { sessionStorage.removeItem("salon-panel"); token = ""; pokazLogowanie(e.message); }
      else $("#grafik").textContent = "Nie udało się wczytać grafiku. Spróbuj odświeżyć.";
    }
  }
  function rysuj(d) {
    const g = $("#grafik"); g.textContent = "";
    const [dzisData] = d.teraz.split(" ");
    const dzis = new Date(dzisData + "T00:00");
    for (let i = 0; i < dni; i++) {
      const dd = new Date(dzis); dd.setDate(dd.getDate() + i);
      const iso = dd.getFullYear() + "-" + String(dd.getMonth() + 1).padStart(2, "0") + "-" + String(dd.getDate()).padStart(2, "0");
      const h = el("div", "dzien", i === 0 ? "Dziś" : i === 1 ? "Jutro" : DNI[dd.getDay()][0].toUpperCase() + DNI[dd.getDay()].slice(1));
      h.append(el("small", null, `${DNI[dd.getDay()]}, ${dd.getDate()}.${String(dd.getMonth() + 1).padStart(2, "0")}`));
      g.append(h);
      const wiz = d.wizyty.filter(w => w.start.startsWith(iso));
      if (!wiz.length) { g.append(el("div", "pusto", "Brak wizyt.")); continue; }
      wiz.forEach(w => {
        const r = el("div", "wiz" + (w.status !== "aktywna" ? " odw" : ""));
        r.append(el("div", "g", w.start.slice(11) + "–" + w.koniec.slice(11)));
        const u = el("div", "u", w.usluga + " · " + w.imie);
        if (w.status !== "aktywna") u.append(el("span", "tag", "odwołana"));
        if (w.zrodlo === "przyklad") u.append(el("span", "tag", "przykład"));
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
    }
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
