/* Cthulhu Hack combat (core book p. 30-34), automated:
   melee = Strength save, ranged = Dexterity; shooting an adjacent target = Disadvantage; success = character damage minus armour;
   failure = the monster strikes back; natural 1 = double damage; natural 20 = the character takes double; character armour (items).
   Other modules can change damage: Hooks.on("hackPlus.degats", ctx => { ctx.real ; ctx.notes ; ctx.victim ; ctx.side }). */
import { MOD, actif, gm1, reglage, MELEE, auContact, tokOf, tokSpeaker, sfx, sonActeur, pick, api, PATH, section, champ, racine, t } from "./cp.mjs";
const BAISSE = { "++": "+", "+": "=", "=": "-", "-": "--", "--": "--" };
Hooks.once("ready", () => {
  if (!actif()) return; const P = CONFIG.Actor.documentClass.prototype; if (!P.rollWeapon || P._hackPlusRW) return; P._hackPlusRW = true; const orig = P.rollWeapon;
  P.rollWeapon = async function (item, options = {}) {
    if (!item || item.system?.dice === "0") return orig.call(this, item, options);
    const melee = MELEE.includes(item.system.range ?? ""); let adv = options.rollAdvantage || "=";
    if (!melee) { const me = this.getActiveTokens()[0], tg = game.user.targets.first();
      if (me && tg && auContact(me, tg)) { adv = BAISSE[adv] ?? adv; ui.notifications.info(t("Combat.boutPortant", { cible: tg.name })); } }
    return this.rollSave(melee ? "str" : "dex", { rollAdvantage: adv, isWeaponRoll: true, itemName: item.name });
  };
});
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const actor = app.document; if (actor?.type !== "character") return; const root = racine(html); if (!root) return;
  for (const row of root.querySelectorAll(".item[data-item-id]")) {
    const item = actor.items.get(row.dataset.itemId); if (item?.type !== "weapon") continue;
    const slot = row.querySelector("summary .item-dice") ?? row.querySelector("summary"); if (!slot || slot.querySelector(".cp-attack")) continue;
    const ranged = !MELEE.includes(item.system.range ?? ""); const b = document.createElement("a"); b.className = "cp-attack";
    b.style.cssText = "margin-right:6px;font-size:1.2em;cursor:pointer;color:#c33;"; b.dataset.tooltip = t(ranged ? "Combat.tirer" : "Combat.frapper");
    b.innerHTML = `<i class="fas ${ranged ? "fa-crosshairs" : "fa-hand-fist"}"></i>`;
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); actor.rollWeapon(item); }); slot.prepend(b);
  }
});
Hooks.on("preCreateChatMessage", (msg, data) => {
  if (!actif()) return; const sy = data.system ?? msg.system;
  const attaque = sy?.rollType === "weapon" || (sy?.rollType === "save" && !!sy?.attackDamage);
  if (attaque && !sy?.damage) { const tg = game.user.targets.first(); const hp = tg?.actor?.system?.hp?.value;
    if (tg?.actor?.type === "opponent" && hp !== undefined && hp <= 0) { ui.notifications.warn(t("Combat.dejaMort", { nom: tg.name })); return false; } }
});
const busy = new Set();
export const dmgData = (roll, side, source, target) => { const armor = side === "character" && target?.type === "opponent" ? (target.armor ?? 0) : 0;
  return { side, source, formula: roll.formula, total: roll.total, armor, real: Math.max(0, roll.total - armor), applied: false, hpBefore: null, hpAfter: null }; };
async function riposte(msg) {
  const sys = msg.system; if (sys.combat !== "awaitingGmDamage" || busy.has(msg.id + "r")) return; busy.add(msg.id + "r");
  const opp = await fromUuid(sys.target?.uuid); if (!opp) return;
  if ((opp.system?.hp?.value ?? 1) <= 0) { await msg.update({ system: { combat: "noDamage" } }); return; }
  if (!reglage("riposteDistance")) {
    const tireur = sys.actor?.uuid ? await fromUuid(sys.actor.uuid) : null; const arme = sys.itemName ? tireur?.items?.find(i => i.type === "weapon" && i.name === sys.itemName) : null;
    const tA = tokOf(sys.actor), tO = tokOf(sys.target);
    if (arme && !MELEE.includes(arme.system.range ?? "") && tA && tO && !auContact(tA, tO)) {
      const ctx = { msg, opp, tireur: tA, cible: tO, gere: false }; Hooks.callAll("hackPlus.tirRate", ctx); if (ctx.gere) return;
      await msg.update({ system: { combat: "noDamage" } }); ChatMessage.create({ content: `<p><em>${t("Combat.tirManque", { nom: opp.name })}</em></p>` }); return; }
  }
  const attaques = (opp.itemTypes?.attack ?? []).filter(a => a.system.hasDamage); if (!attaques.length) return;
  const atk = pick(attaques); const roll = await new Roll(atk.system.damageFormula).evaluate();
  await msg.update({ system: { combat: "resolved", damage: dmgData(roll, "opponent", atk.name, sys.actor) }, rolls: [...msg.rolls, roll].map(r => r.toJSON()) });
  vfxGriffes(tokOf(sys.actor));
}
async function pvp(msg) {
  const sys = msg.system; if (busy.has(msg.id + "p")) return;
  if (!["weapon", "save"].includes(sys.rollType) || sys.result !== "success" || sys.target?.type !== "character" || sys.isCombat || sys.damage) return;
  if (sys.rollType === "save" && !sys.attackDamage) return; busy.add(msg.id + "p");
  const atk = await fromUuid(sys.actor?.uuid); if (!atk) return; const id = sys.attackDamage || "armedDamage"; const f = atk.system.attributes?.[id]?.value; if (!f || f === "0") return;
  const roll = await new Roll(f).evaluate(); const lib = sys.itemName || t("Combat.degats");
  await ChatMessage.create({ type: "card", speaker: msg.speaker, rolls: [roll], system: { rollType: "damage", label: lib, itemName: sys.itemName, actor: sys.actor, target: sys.target, damage: dmgData(roll, "character", lib, sys.target) } });
}
export const armurePJ = (actor) => actor.items.reduce((s, i) => s + (Number(i.getFlag(MOD, "armure")) || 0), 0);
async function appliquer(msg) {
  const sys = msg.system, dmg = sys?.damage; if (!dmg || dmg.applied || !sys.canApplyDamage || busy.has(msg.id + "d")) return;
  const vd = sys.victim; if (!vd?.uuid) return; busy.add(msg.id + "d"); const victim = await fromUuid(vd.uuid); if (!victim) return;
  const ctx = { msg, victim, side: dmg.side, real: dmg.real, total: dmg.total, armor: dmg.armor ?? 0, notes: [] };
  if (sys.isCombat) { const d20 = msg.rolls?.[0]; const nat = d20 && /d20/.test(d20.formula) ? d20.total : null;
    if (nat === 1 && dmg.side === "character") { ctx.real = Math.max(0, dmg.total * 2 - ctx.armor); ctx.notes.push(t("Combat.nat1", { total: dmg.total, armure: ctx.armor ? t("Combat.moinsArmure", { n: ctx.armor }) : "" })); }
    if (nat === 20 && dmg.side === "opponent") { ctx.real = dmg.total * 2; ctx.notes.push(t("Combat.nat20", { total: dmg.total })); } }
  if (dmg.side === "opponent" && victim.type === "character" && ctx.real > 0) { const ar = armurePJ(victim);
    if (ar) { ctx.real = Math.max(0, ctx.real - ar); ctx.notes.push(t("Combat.armurePJ", { nom: victim.name, n: ar })); } }
  Hooks.callAll("hackPlus.degats", ctx);
  const hpBefore = victim.system.hp.value, hpAfter = Math.max(0, hpBefore - ctx.real);
  await victim.update({ "system.hp.value": hpAfter });
  if (ctx.real > 0) setTimeout(() => sonActeur(victim, hpAfter <= 0), 450);
  await msg.update({ "system.damage": { ...dmg, real: ctx.real, applied: true, hpBefore, hpAfter } });
  if (ctx.notes.length) ChatMessage.create({ content: `<p><em>${ctx.notes.join(" ")}</em></p>` });
  if (hpAfter <= 0 && hpBefore > 0) {
    if (victim.type === "opponent") { if (!reglage("combatAuto")) try { await victim.toggleStatusEffect("dead", { active: true, overlay: true }); } catch (e) {} }   // otherwise combat-auto.mjs does it
    else if (!reglage("horsJeu")) ChatMessage.create({ content: `<p>${t("Combat.effondre", { nom: victim.name })}</p>` });
  }
}
const onCard = async (msg) => { if (!actif() || !gm1() || msg.type !== "card" || !reglage("degatsAuto")) return;
  try { await riposte(msg); await pvp(msg); await appliquer(msg); } catch (e) { console.error("hack-plus | damage", e); } };
Hooks.on("createChatMessage", (msg) => setTimeout(() => onCard(msg), 250));
Hooks.on("updateChatMessage", (msg) => setTimeout(() => onCard(msg), 100));
/* Sounds and visual effects (weapon names recognised in French, English and Spanish) */
const sonTir = (n = "") => { n = n.toLowerCase();
  if (/mitraill|mp ?\d|rafale|thompson|tommy|submachine|smg|subfusil|ametralladora/.test(n)) return "tir-rafale";
  if (/pompe|shotgun|escopeta/.test(n)) return "tir-shotgun"; if (/grenade|granada|dynamit|dinamita/.test(n)) return "explosion";
  if (/pistol|revolver|luger|colt|c96|derringer/.test(n)) return "tir-pistolet";
  if (/fusil|carabin|lebel|mauser|winchester|gewehr|springfield|enfield|rifle/.test(n)) return "tir-fusil"; return null; };
const genreArme = (item, nom, label) => { const n = (item?.name ?? nom ?? "").toLowerCase(); if (item && MELEE.includes(item.system?.range ?? "x")) return "melee";
  const s = sonTir(n); return s === "tir-rafale" ? "rafale" : s === "tir-shotgun" ? "pompe" : s === "explosion" ? "grenade" : s ? "tir" : "melee"; };
export function vfxAttaque(src, tgt, kind, hit) {
  if (!reglage("vfx") || !globalThis.Sequence || !src || !tgt) return; const V = `${PATH}/vfx/`;
  const a = src.center, b = tgt.center, g = canvas.grid.size; const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const side = Math.random() < 0.5 ? -1 : 1; const rate = { x: b.x + ux * g * 2.2 - uy * side * g * 0.8, y: b.y + uy * g * 2.2 + ux * side * g * 0.8 };
  const bouche = { x: a.x + ux * src.w * 0.45, y: a.y + uy * src.h * 0.45 }; const s = new Sequence();
  if (kind === "melee") { s.effect().aboveLighting().file(V + "coup.webp").atLocation(tgt).rotateTowards(src).scaleToObject(1.3).duration(450).fadeIn(60).fadeOut(250);
    if (hit) s.effect().aboveLighting().file(V + "sang.webp").atLocation(tgt).scaleToObject(0.8).randomRotation().delay(150).duration(1300).fadeOut(650); return s.play(); }
  if (kind === "grenade") { s.effect().aboveLighting().file(V + "impact.webp").atLocation(hit ? tgt : rate).scaleToObject(2.4).duration(700).fadeOut(400); return s.play(); }
  const n = kind === "rafale" ? 3 : kind === "pompe" ? 5 : 1, pas = kind === "rafale" ? 110 : 15;
  for (let i = 0; i < n; i++) {
    const ecart = kind === "pompe" ? (Math.random() - 0.5) * g * 0.9 : (kind === "rafale" ? (Math.random() - 0.5) * g * 0.3 : 0);
    const fin = hit ? { x: b.x - uy * ecart, y: b.y + ux * ecart } : { x: rate.x - uy * ecart, y: rate.y + ux * ecart };
    if (i === 0 || kind === "rafale") s.effect().aboveLighting().file(V + "flamme.webp").atLocation(bouche).rotateTowards(tgt).size(g * 0.85).delay(i * pas).duration(150).fadeOut(90);
    s.effect().aboveLighting().file(V + "traceur.webp").atLocation(bouche).stretchTo(fin).delay(i * pas + 20).duration(160).fadeOut(100);
    if (hit) s.effect().aboveLighting().file(V + "sang.webp").atLocation(fin).size(g * 0.5).randomRotation().delay(i * pas + 140).duration(1100).fadeOut(600);
    else s.effect().aboveLighting().file(V + "impact.webp").atLocation(fin).size(g * 0.35).delay(i * pas + 140).duration(300).fadeOut(200);
  }
  return s.play();
}
export function vfxGriffes(tgt) {
  if (!reglage("vfx") || !globalThis.Sequence || !tgt) return; const V = `${PATH}/vfx/`;
  new Sequence().effect().aboveLighting().file(V + "griffes.webp").atLocation(tgt).size(canvas.grid.size * 1.1).rotate(Math.random() * 50 - 25).delay(150).duration(1100).fadeIn(50).fadeOut(500)
    .effect().aboveLighting().file(V + "sang.webp").atLocation(tgt).size(canvas.grid.size * 0.6).randomRotation().delay(250).duration(1200).fadeOut(600).play();
}
Hooks.on("createChatMessage", (msg) => {
  if (!actif() || !gm1()) return; const sy = msg.system; if (!["weapon", "save"].includes(sy?.rollType) || sy?.damage?.side || (!sy.itemName && sy.rollType !== "weapon")) return;
  const src = tokSpeaker(msg.speaker), tgt = tokOf(sy.target); const item = src?.actor?.items.find(i => i.name === sy.itemName);
  const s = sonTir(sy.itemName); if (s) sfx(s, 0.85);
  if (src && tgt) try { vfxAttaque(src, tgt, genreArme(item, sy.itemName, sy.label), sy.result === "success"); } catch (e) { console.warn("hack-plus | vfx", e); }
});
api({ dmgData, armurePJ, vfxAttaque, vfxGriffes });
