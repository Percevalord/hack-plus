/* New character in one minute: button in the Actors tab. Name, archetype (system compendium), occupation; saves rolled as in the book
   (3d6; after a total of 15 or more, the next one is 2d6+2), the best goes to the archetype's primary save, the next two to its other saves;
   then tick 2 secondary abilities (the primary one is given). */
import { actif, api, norm, racine, gms, t } from "./cp.mjs";
const SAVES = ["str", "dex", "con", "wis", "int", "cha"];
const capas = (desc, re) => { const m = new RegExp(`(?:${re})\\s*<\\/strong>\\s*:\\s*([^<]*)`, "i").exec(desc ?? ""); return m ? m[1].split(",").map(s => s.trim()).filter(Boolean) : []; };
const packs = (fr, en) => (game.i18n.lang === "fr" ? [fr, en] : [en, fr]).map(id => game.packs.get(id)).filter(Boolean);
export async function tirerSauvegardes() {
  const vals = []; let bonus = false;
  for (let i = 0; i < 6; i++) { const r = await new Roll(bonus ? "2d6+2" : "3d6").evaluate(); vals.push(r.total); bonus = r.total >= 15 && !bonus; }
  return vals;
}
export async function nouveauPersonnage() {
  const pa = packs("cthack.archetypes", "cthack.archetypes-en")[0]; if (!pa) return ui.notifications.error(t("Generateur.pasArchetypes"));
  const archs = (await pa.getDocuments()).sort((a, b) => a.name.localeCompare(b.name));
  const DV2 = foundry.applications.api.DialogV2;
  const f1 = await DV2.prompt({ window: { title: t("Generateur.titre") }, content: `<div style="display:grid;grid-template-columns:auto 1fr;gap:6px;align-items:center">
    <label>${t("Generateur.nom")}</label><input name="nom" type="text" autofocus>
    <label>${t("Generateur.archetype")}</label><select name="arch">${archs.map(a => `<option value="${a.id}">${a.name}</option>`).join("")}</select>
    <label>${t("Generateur.metier")}</label><input name="metier" type="text" placeholder="${t("Generateur.metierAide")}"></div>`,
    ok: { label: t("Generateur.suivant"), callback: (ev, btn) => ({ nom: btn.form.elements.nom.value.trim(), arch: btn.form.elements.arch.value, metier: btn.form.elements.metier.value.trim() }) }, rejectClose: false });
  if (!f1) return; const A = archs.find(a => a.id === f1.arch); const s = A.system;
  const prim = capas(s.description, "Primaire|Primary|Primaria")[0], second = capas(s.description, "Secondaires|Secondary|Secondaries|Secundarias");
  const f2 = second.length ? await DV2.prompt({ window: { title: t("Generateur.titreCapas", { arch: A.name }) },
    content: `<p>${t("Generateur.primaire")} : <strong>${prim ?? "—"}</strong></p><p>${t("Generateur.choisis")}</p>${second.map((c, i) => `<label style="display:block"><input type="checkbox" name="c${i}" value="${c}"> ${c}</label>`).join("")}`,
    ok: { label: t("Generateur.creer"), callback: (ev, btn) => [...btn.form.querySelectorAll("input:checked")].map(i => i.value) }, rejectClose: false }) : [];
  if (f2 === null || f2 === undefined) return; if (second.length && f2.length !== 2) ui.notifications.warn(t("Generateur.pasDeux", { n: f2.length }));
  const vals = (await tirerSauvegardes()).sort((a, b) => b - a); const ordre = [s.primarysave, s.secondarysave1, s.secondarysave2].filter(x => SAVES.includes(x));
  const reste = SAVES.filter(x => !ordre.includes(x)).sort(() => Math.random() - 0.5); const saves = {};
  [...ordre, ...reste].forEach((k, i) => saves[k] = { value: vals[i], advantage: k === s.primarysave });
  const hp = Number(s.hitpoints) || 10;
  const actor = await Actor.create({ name: f1.nom || t("Generateur.sansNom", { arch: A.name }), type: "character", img: A.img, system: { archetype: A.name, occupation: f1.metier, saves, hp: { value: hp, max: hp },
    attributes: { flashlights: { value: s.flashlights, max: s.flashlights }, smokes: { value: s.smokes, max: s.smokes }, sanity: { value: s.sanity, max: s.sanity },
      hitDice: { value: s.hitdice }, wealthDice: { value: s.wealthDice }, armedDamage: { value: s.armeddamage }, unarmedDamage: { value: s.unarmeddamage } } } });
  const items = [];
  for (const n of [prim, ...f2].filter(Boolean)) { let d = null;
    for (const p of packs("cthack.abilities", "cthack.abilities-en")) { const e = (await p.getIndex()).find(x => norm(x.name) === norm(n)); if (e) { d = (await p.getDocument(e._id)).toObject(); break; } }
    if (d) { delete d._id; items.push(d); } else ui.notifications.warn(t("Generateur.capaAbsente", { cap: n })); }
  if (items.length) await actor.createEmbeddedDocuments("Item", items);
  const lib = SAVES.map(k => `${game.i18n.localize(`CTHACK.Save${k[0].toUpperCase()}${k.slice(1)}Abbr`)} ${saves[k].value}${saves[k].advantage ? "*" : ""}`).join(" · ");
  ChatMessage.create({ whisper: gms(), content: `<p>🧑 ${t("Generateur.cree", { nom: actor.name, arch: A.name + (f1.metier ? ", " + f1.metier : "") })}<br>${t("Generateur.sauvegardes")} : ${lib}<br>${t("Generateur.capacites")} : ${items.map(i => i.name).join(", ")}</p>` });
  actor.sheet.render(true); return actor;
}
Hooks.on("renderActorDirectory", (app, html) => {
  if (!actif() || !game.user.can("ACTOR_CREATE")) return; const root = racine(html); if (!root || root.querySelector(".cp-nouveau")) return;
  const host = root.querySelector(".header-actions") ?? root.querySelector("header"); if (!host) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "cp-nouveau"; b.innerHTML = `<i class="fas fa-dice"></i> ${t("Generateur.bouton")}`;
  b.addEventListener("click", () => nouveauPersonnage()); host.append(b);
});
api({ nouveauPersonnage, tirerSauvegardes });
