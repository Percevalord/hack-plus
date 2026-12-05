/* Counted ammunition: a weapon with "Max ammo" (Hack+ section of the item) uses one round per shot (or "Rounds per shot").
   Empty weapon = "Click!". A box of cartridges picked up reloads the weapons by itself. */
import { MOD, actif, gm1, sfx, api, t } from "./cp.mjs";
const AM = (i) => i?.getFlag(MOD, "ammoMax");
export const aDesMunitions = (i) => i?.type === "weapon" && Number(AM(i)) > 0;
export const munitions = (i) => Number(i.getFlag(MOD, "ammo") ?? AM(i) ?? 0);
const ligne = (n, max) => `<p class="cp-ammo"><strong>${t("Munitions.ligne", { n, max })}</strong>${n === 0 ? ` — <em>${t("Munitions.videTexte")}</em>` : ""}</p>`;
export async function setMunitions(item, n) {
  const max = Number(AM(item)) || n; const desc = (item.system.description || "").replace(/<p class="cp-ammo">.*?<\/p>/s, "");
  await item.update({ [`flags.${MOD}.ammo`]: n, "system.description": ligne(n, max) + desc });
}
const arme = (sys, speaker) => { if (sys?.rollType !== "weapon" || !sys.itemName) return null;
  const actor = (sys.actor?.uuid && fromUuidSync(sys.actor.uuid)) || ChatMessage.getSpeakerActor(speaker);
  const l = (actor?.items ?? []).filter(i => i.name === sys.itemName && aDesMunitions(i)); return l.find(i => munitions(i) > 0) ?? l[0] ?? null; };
// Two shots at the same instant (double-click, two players): the shot is reserved at once and the decrements are queued, so no round is lost or fired for free.
const reserve = new Map(), file = new Map();
const cout = (i) => Number(i.getFlag(MOD, "ammoCost")) || 1;
Hooks.on("preCreateChatMessage", (msg, data) => {
  if (!actif()) return; const sys = data.system ?? msg.system; const item = arme(sys, data.speaker ?? msg.speaker); if (!item) return;
  if (!game.user.targets.size && !(sys.targetsCount > 0)) { ui.notifications.warn(t("Munitions.cible", { arme: item.name })); return false; }
  if (munitions(item) - (reserve.get(item.id) ?? 0) <= 0) { ChatMessage.create({ speaker: msg.speaker, content: `<p>${t("Munitions.clic", { arme: item.name })}</p>` }); sfx("arme-vide", 0.9); return false; }
  const c = cout(item); reserve.set(item.id, (reserve.get(item.id) ?? 0) + c);
  setTimeout(() => reserve.set(item.id, Math.max(0, (reserve.get(item.id) ?? 0) - c)), 15000);   // safety net if the message is cancelled by another module
});
Hooks.on("createChatMessage", async (msg, opts, userId) => {
  if (!actif() || userId !== game.user.id) return; const item = arme(msg.system, msg.speaker); if (!item) return;
  const c = cout(item); reserve.set(item.id, Math.max(0, (reserve.get(item.id) ?? 0) - c));
  const suite = (file.get(item.id) ?? Promise.resolve()).then(() => setMunitions(item, Math.max(0, munitions(item) - c)));
  file.set(item.id, suite.catch(() => {})); await suite;
});
async function recharger(actor) {
  if (!actor || actor.type !== "character") return;
  for (const box of actor.items.filter(i => Number(i.getFlag(MOD, "recharge")) > 0)) {
    let n = Number(box.getFlag(MOD, "recharge")); const noms = String(box.getFlag(MOD, "rechargeArmes") ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    const armes = actor.items.filter(i => aDesMunitions(i) && (!noms.length || noms.some(x => i.name.toLowerCase().includes(x)))).sort((a, b) => munitions(a) - munitions(b));
    for (const g of armes) { const add = Math.min(n, Number(AM(g)) - munitions(g)); if (add <= 0) continue; await setMunitions(g, munitions(g) + add); n -= add;
      ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${t("Munitions.recharge", { nom: actor.name, arme: g.name, n: add })}</p>` }); sfx("recharge", 0.8); }
    if (n <= 0) await box.delete(); else if (n !== Number(box.getFlag(MOD, "recharge"))) await box.setFlag(MOD, "recharge", n);
  }
}
Hooks.on("createItem", (item) => { if (!actif() || !gm1() || !item.parent) return; if (item.getFlag(MOD, "recharge") || aDesMunitions(item)) setTimeout(() => recharger(item.parent), 300); });
Hooks.on("updateItem", (item, ch) => { if (!actif() || !gm1() || !item.parent) return; if (foundry.utils.hasProperty(ch, `flags.${MOD}.recharge`) || foundry.utils.hasProperty(ch, `flags.${MOD}.ammoMax`)) setTimeout(() => recharger(item.parent), 300); });
api({ setMunitions, munitions });
