/* Active abilities in one click: lightning button in front of every limited ability (once per hour / session / fight).
   Automated: Field Medic (heals 1d6), Adrenaline Rush (Hit Die → HP), Steady Hand (automatic hit: damage applied to the target).
   Others: effect reminded in chat and use counted. Recharge: "per fight" at the end of combat, "per hour" every hour of play,
   everything with the macro "Hack+ — New session". */
import { actif, gm1, api, estPJ, racine, strip, gms, estCapacite, t } from "./cp.mjs";
import { soigner, infoParticipant, infoCible } from "./objets.mjs";
import { dmgData } from "./combat.mjs";
// key (system) + names in French / English / Spanish (normalised, without accents)
const CAP = {
  mainSure: [["STEHAN", "IMPSTEHAN"], ["main sure", "main sure amelioree", "steady hand", "improved steady hand", "pulso firme", "mano firme"]],
  medecin: [["FIEMED", "medecin-de-terrain-ameliore"], ["medecin de terrain", "medecin de terrain ameliore", "field medicine", "field medic", "medico de campo", "medicina de campo"]],
  poussee: [["ADRRUS"], ["poussee d'adrenaline", "adrenaline rush", "subidon de adrenalina", "subida de adrenalina"]],
  erudit: [["ERU"], ["erudit", "erudite", "erudito"]],
  deduction: [["DED"], ["deduction", "deduccion"]],
};
const est = (item, k) => estCapacite(item, ...CAP[k]);
const limitee = (i) => (i.system.uses?.max ?? 0) > 0;
const verrou = new Set();   // a second click while the first one is being counted is ignored (no double use)
async function decompter(item) { if (!limitee(item)) return true;
  if (verrou.has(item.id)) return false; verrou.add(item.id);
  try { const u = item.system.uses;
    if ((u.value ?? 0) <= 0) { ui.notifications.warn(t("Capacites.dejaUtilisee", { cap: item.name, quand: t(`Capacites.per.${u.per}`) })); return false; }
    await item.update({ "system.uses.value": u.value - 1 }); return true;
  } finally { verrou.delete(item.id); } }
export async function capacite(actor, item) {
  const sp = ChatMessage.getSpeaker({ actor }); let txt;
  if (est(item, "mainSure")) {
    const tg = game.user.targets.first(); if (!tg) return ui.notifications.warn(t("Capacites.cibler", { cap: item.name }));
    if (!(await decompter(item))) return; const f = actor.system.attributes?.armedDamage?.value || "d6"; const roll = await new Roll(f).evaluate(); const cible = infoCible(tg);
    await ChatMessage.create({ type: "card", speaker: sp, rolls: [roll], system: { rollType: "damage", label: item.name, itemName: item.name, actor: infoParticipant(actor), target: cible, damage: dmgData(roll, "character", item.name, cible) } });
    return ChatMessage.create({ speaker: sp, content: `<p>🎯 ${t("Capacites.mainSure", { nom: actor.name, cap: item.name, cible: tg.name })}</p>` });
  }
  if (!(await decompter(item))) return;
  if (est(item, "medecin")) { if (game.combat?.started) ui.notifications.info(t("Capacites.horsCombat", { cap: item.name })); txt = await soigner(actor, "1d6", item.name); }
  else if (est(item, "poussee")) { const d = actor.system.attributes?.hitDice?.value || "d6"; const r = await new Roll(d).evaluate(); const hp = actor.system.hp; const nv = Math.min(hp.max, hp.value + r.total);
    await actor.update({ "system.hp.value": nv }); txt = t("Capacites.poussee", { cap: item.name, de: d, r: r.total, avant: hp.value, apres: nv }); }
  else if (est(item, "erudit")) txt = t("Capacites.erudit", { cap: item.name });
  else if (est(item, "deduction")) txt = t("Capacites.deduction", { cap: item.name });
  else txt = `<strong>${item.name}</strong> : ${strip(item.system.description)}`;
  await ChatMessage.create({ speaker: sp, content: `<p>⚡ ${t("Capacites.utilise", { nom: actor.name })}<br>${txt}</p>` });
}
const auto = (i) => Object.keys(CAP).some(k => est(i, k));
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const actor = app.document; if (actor?.type !== "character") return; const root = racine(html); if (!root) return;
  for (const row of root.querySelectorAll(".item[data-item-id]")) {
    const item = actor.items.get(row.dataset.itemId); if (item?.type !== "ability" || !(limitee(item) || auto(item))) continue;
    const slot = row.querySelector("summary .item-dice") ?? row.querySelector("summary .item-controls") ?? row.querySelector("summary"); if (!slot || slot.querySelector(".cp-cap")) continue;
    const u = item.system.uses, vide = limitee(item) && (u.value ?? 0) <= 0; const b = document.createElement("a"); b.className = "cp-cap";
    b.style.cssText = `margin-right:6px;font-size:1.15em;cursor:pointer;color:${vide ? "#777" : "#d9a400"};`;
    b.dataset.tooltip = t("Capacites.bouton") + (limitee(item) ? ` (${u.value ?? 0}/${u.max})` : ""); b.innerHTML = `<i class="fas fa-bolt"></i>`;
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); capacite(actor, item); }); slot.prepend(b);
  }
});
export async function recharger(pers = ["Session", "Hour", "Fight"], acteurs = game.actors.filter(estPJ)) {
  let n = 0; for (const a of acteurs) { const up = a.items.filter(i => limitee(i) && pers.includes(i.system.uses.per) && i.system.uses.value < i.system.uses.max).map(i => ({ _id: i.id, "system.uses.value": i.system.uses.max }));
    if (up.length) { await a.updateEmbeddedDocuments("Item", up); n += up.length; } } return n; }
Hooks.on("deleteCombat", async (c) => { if (!actif() || !gm1()) return; if (await recharger(["Fight"], c.combatants.map(x => x.actor).filter(estPJ))) ChatMessage.create({ whisper: gms(), content: `<p><em>${t("Capacites.rechargeCombat")}</em></p>` }); });
let minutes = 0;
Hooks.once("ready", async () => {
  if (!actif() || !gm1()) return;
  setInterval(async () => { if (game.paused) return; if (++minutes >= 60) { minutes = 0; if (await recharger(["Hour"])) ChatMessage.create({ whisper: gms(), content: `<p><em>${t("Capacites.rechargeHeure")}</em></p>` }); } }, 60000);
  const nom = t("Capacites.macroNom");
  if (!game.macros.find(m => m.getFlag("hack-plus", "session"))) await Macro.create({ name: nom, type: "script", img: "icons/svg/clockwork.svg", flags: { "hack-plus": { session: true } },
    command: `const n = await HackPlus.recharger();\nChatMessage.create({ content: "<p>" + game.i18n.format("CTHP.Capacites.nouvelleSession", { n }) + "</p>" });` });
});
api({ capacite, recharger });
