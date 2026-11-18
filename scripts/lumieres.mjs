/* Lights: an item marked as a "Light source" lights the area around its bearer's token when lit (flame button on the sheet).
   The radius follows the scene width and the item's usage die; every N minutes of play the usage die is tested (drops on 1-2, out at 0). */
import { MOD, actif, gm1, reglage, LADDER, baisse, api, racine, t } from "./cp.mjs";
const R = { fort: { d12: [0.64, 0.78], d10: [0.64, 0.78], d8: [0.62, 0.75], d6: [0.52, 0.65], d4: [0.36, 0.5] } };
export const SOURCES = {
  lampe:    { color: "#fff6dc", anim: null,    r: R.fort },
  lanterne: { color: "#ffc27a", anim: "torch", r: R.fort },
  torche:   { color: "#ff9f43", anim: "torch", r: { d12: [0.55, 0.7], d10: [0.55, 0.7], d8: [0.5, 0.66], d6: [0.42, 0.58], d4: [0.3, 0.45] } },
  bougie:   { color: "#ffb060", anim: "flame", r: { d12: [0.22, 0.38], d10: [0.22, 0.38], d8: [0.2, 0.35], d6: [0.16, 0.3], d4: [0.12, 0.24] } },
  briquet:  { color: "#ffa04a", anim: "flame", r: { d12: [0.1, 0.2], d10: [0.1, 0.2], d8: [0.09, 0.18], d6: [0.07, 0.15], d4: [0.05, 0.12] } },
};
const L = (i) => i?.getFlag(MOD, "lumiere"); const allume = (i) => !!i?.getFlag(MOD, "allume");
const anim = (k, d) => k.anim === null ? (d === "d4" ? { type: "torch", speed: 9, intensity: 2 } : { type: null }) : { type: k.anim, speed: d === "d4" ? 5 : 3, intensity: d === "d4" ? 7 : 4 };
export function lumiere(actor, scene) {
  let best = null; for (const i of actor.items.filter(i => SOURCES[L(i)] && allume(i))) { const k = SOURCES[L(i)], d = i.system.dice || "d6"; const r = k.r[d]; if (r && (!best || r[1] > best.r[1])) best = { k, r, d }; }
  if (!best || !scene) return { bright: 0, dim: 0, animation: { type: null } };
  const W = scene.width * scene.grid.distance / scene.grid.size;
  return { bright: best.r[0] * W, dim: best.r[1] * W, color: best.k.color, alpha: 0.15, luminosity: 0.4, attenuation: 0.5, coloration: 0, animation: anim(best.k, best.d) };
}
export async function synchro(actor) { if (!actor || actor.type !== "character") return;
  for (const sc of game.scenes) for (const tk of sc.tokens.filter(x => x.actorId === actor.id)) await tk.update({ light: lumiere(actor, sc) }); }
export async function allumer(item, on) {
  await item.update({ [`flags.${MOD}.allume`]: on, [`flags.${MOD}.minutes`]: 0 });
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: item.parent }), content: `<p><em>${t(on ? "Lumiere.allume" : "Lumiere.eteint", { nom: item.parent.name, objet: item.name })}</em></p>` });
}
Hooks.on("updateItem", (item, ch) => { if (actif() && gm1() && item.parent && L(item) && (foundry.utils.hasProperty(ch, `flags.${MOD}`) || ch.system?.dice)) synchro(item.parent); });
Hooks.on("createItem", (item) => { if (actif() && gm1() && item.parent && allume(item)) synchro(item.parent); });
Hooks.on("deleteItem", (item) => { if (actif() && gm1() && item.parent && allume(item)) synchro(item.parent); });
Hooks.on("preCreateToken", (doc, data) => { if (!actif()) return; const a = game.actors.get(data.actorId); if (a?.type !== "character" || !a.items.some(i => L(i))) return; doc.updateSource({ light: lumiere(a, doc.parent) }); });
async function tic() {
  const N = reglage("lampesMinutes"); if (!actif() || !gm1() || game.paused || !N) return; const sc = game.scenes.active;
  for (const a of game.actors.filter(a => a.type === "character")) for (const i of a.items.filter(i => L(i) && allume(i))) {
    if (!sc?.tokens.some(x => x.actorId === a.id)) continue; const m = (Number(i.getFlag(MOD, "minutes")) || 0) + 1;
    if (m < N) { await i.setFlag(MOD, "minutes", m); continue; }
    const d = i.system.dice; if (!LADDER.slice(0, 5).includes(d)) continue; const r = await new Roll(d).evaluate(); const rate = r.total <= 2, nd = rate ? baisse(d) : d;
    const up = { [`flags.${MOD}.minutes`]: 0 }; if (rate) up["system.dice"] = nd; if (nd === "0") up[`flags.${MOD}.allume`] = false; await i.update(up);
    const v = { objet: i.name, nom: a.name, de: d, r: r.total, nd };
    const txt = !rate ? t("Lumiere.brule", v) : nd === "0" ? `<strong>${t("Lumiere.fin." + L(i), v)}</strong>` : t("Lumiere.faiblit", v);
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }), content: `<p>🔦 ${txt}</p>` });
  }
}
Hooks.once("ready", () => setInterval(tic, 60000));
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const actor = app.document; if (actor?.type !== "character") return; const root = racine(html); if (!root) return;
  for (const row of root.querySelectorAll(".item[data-item-id]")) {
    const item = actor.items.get(row.dataset.itemId); if (!SOURCES[L(item)]) continue; const slot = row.querySelector("summary .item-dice") ?? row.querySelector("summary"); if (!slot || slot.querySelector(".cp-light")) continue;
    const on = allume(item), vide = item.system.dice === "0"; const b = document.createElement("a"); b.className = "cp-light";
    b.style.cssText = `margin-right:6px;font-size:1.2em;cursor:pointer;color:${on ? "#ffb100" : "#777"};`; b.dataset.tooltip = t(vide ? "Lumiere.epuisee" : on ? "Lumiere.eteindre" : "Lumiere.allumer"); b.innerHTML = `<i class="fas fa-fire"></i>`;
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); if (vide && !on) return ui.notifications.warn(t("Lumiere.epuiseeObjet", { objet: item.name })); allumer(item, !on); }); slot.prepend(b);
  }
});
api({ SOURCES, allumer, synchroLumiere: synchro });
