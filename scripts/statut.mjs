/* System window "Players status": adds the light (lit? usage die) and the ammunition of every character. */
import { MOD, actif, t } from "./cp.mjs";
import { SOURCES } from "./lumieres.mjs";
Hooks.on("renderCtHackManager", (app, html) => {
  if (!actif()) return; const root = html instanceof HTMLElement ? html : html?.[0]; if (!root || root.querySelector(".cp-col")) return;
  const tete = root.querySelector("thead tr"); if (!tete) return; const ref = tete.children[2];
  for (const k of ["Statut.lumiere", "Statut.munitions"]) { const th = document.createElement("th"); th.className = "cp-col"; th.textContent = t(k); tete.insertBefore(th, ref); }
  for (const tr of root.querySelectorAll("tr.character-resume")) {
    const a = game.actors.get(tr.dataset.characterId); const ref2 = tr.children[2];
    const lampes = a ? a.items.filter(i => SOURCES[i.getFlag(MOD, "lumiere")]) : []; const on = lampes.find(i => i.getFlag(MOD, "allume"));
    const lum = !lampes.length ? "—" : on ? `🔥 ${on.system.dice}` : `${t("Statut.eteinte")} (${lampes.map(i => i.system.dice).join("/")})`;
    const armes = a ? a.items.filter(i => i.type === "weapon" && Number(i.getFlag(MOD, "ammoMax")) > 0) : [];
    const mun = armes.length ? armes.map(i => `${i.name} ${i.getFlag(MOD, "ammo") ?? i.getFlag(MOD, "ammoMax")}/${i.getFlag(MOD, "ammoMax")}`).join("<br>") : "—";
    for (const v of [lum, mun]) { const td = document.createElement("td"); td.className = "cp-col"; td.style.fontSize = "0.85em"; td.innerHTML = v; tr.insertBefore(td, ref2); }
  }
});
Hooks.on("updateItem", (item) => { if (!actif() || item.parent?.type !== "character") return; const m = game.system.applicationManager; if (m?.rendered) m.render(false); });
