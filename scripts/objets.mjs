/* Items: "Hack+" section at the bottom of every item sheet (ammo, armour, light, reload, "Use" effect)
   and green "Use" button on the character sheet: the effect is shown in chat and the usage die is rolled. */
import { MOD, actif, gm1, LADDER, baisse, api, section, champ, racine, gms, t } from "./cp.mjs";
import { SOURCES } from "./lumieres.mjs";
import { setMunitions } from "./munitions.mjs";
export const infoParticipant = (actor, tokenDoc) => { tokenDoc ??= actor.token ?? actor.getActiveTokens(true, true)[0];
  return { uuid: actor.uuid, tokenUuid: tokenDoc?.uuid ?? "", name: tokenDoc?.name ?? actor.name, img: tokenDoc?.texture?.src ?? actor.img, type: actor.type }; };
export const infoCible = (token) => { const a = token?.actor; if (!a) return null; const o = a.type === "opponent";
  return { ...infoParticipant(a, token.document), armor: o ? a.system.armor : null, malus: o ? a.system.malus : null }; };
export async function deUsage(item) {
  const d = item.system.dice; if (!LADDER.slice(0, 5).includes(d)) return "";
  const r = await new Roll(d).evaluate(); const b = r.total <= 2; const nd = b ? baisse(d) : d; if (b) await item.update({ "system.dice": nd });
  const fin = b ? (nd === "0" ? `<strong>${t("Objets.epuise")}</strong>` : t("Objets.passeA", { de: nd })) : t("Objets.tientBon");
  return `<br><span style="font-size:0.85em">${t("Objets.deUsage")} ${d} : ${r.total} — ${fin}</span>`;
}
// Heals the targeted character, or the user himself (never a targeted monster)
export async function soigner(actor, formule, titre) {
  const c = game.user.targets.first()?.actor; const tg = c?.type === "character" ? c : actor; const r = await new Roll(formule).evaluate();
  const hp = tg.system.hp; const nv = Math.min(hp.max, hp.value + r.total);
  if (tg.isOwner) await tg.update({ "system.hp.value": nv }); else game.socket.emit(`module.${MOD}`, { soin: tg.uuid, gain: r.total });
  return `${titre ? titre + " — " : ""}${t("Objets.soins", { formule, r: r.total, nom: tg.name, avant: hp.value, apres: nv })}`;
}
Hooks.once("ready", () => game.socket.on(`module.${MOD}`, async (d) => { if (!gm1() || !d?.soin) return; const a = await fromUuid(d.soin); if (a) await a.update({ "system.hp.value": Math.min(a.system.hp.max, a.system.hp.value + (d.gain ?? 0)) }); }));
function detecteur(actor, portee) {
  const me = actor.getActiveTokens()[0]; const sc = canvas.scene; if (!me || !sc) return t("Objets.detPasCarte");
  const m = sc.grid.distance / sc.grid.size; let best = null;
  for (const tk of canvas.tokens.placeables) { const a = tk.actor; if (a?.type !== "opponent" || (a.system.hp?.value ?? 1) <= 0 || a.getFlag(MOD, "humain")) continue;
    const d = Math.hypot(tk.center.x - me.center.x, tk.center.y - me.center.y) * m; if (d <= portee && (best === null || d < best)) best = d; }
  if (best === null) return t("Objets.detRien", { portee });
  return t(best < portee * 0.15 ? "Objets.detBrule" : best < portee * 0.4 ? "Objets.detChaud" : "Objets.detTiede", { portee });
}
export async function utiliser(actor, item) {
  const effet = item.getFlag(MOD, "effet"), action = item.getFlag(MOD, "action") || ""; if (!effet && !action) return;
  if (item.system.dice === "0") return ui.notifications.warn(t("Objets.epuiseObjet", { objet: item.name }));
  const sp = ChatMessage.getSpeaker({ actor }); let txt = `<p>✋ ${t("Objets.utilise", { nom: actor.name, objet: item.name })}${effet ? "<br>" + effet : ""}`;
  if (action === "soin") txt += "<br>" + await soigner(actor, item.getFlag(MOD, "soin") || "1d6");
  txt += (await deUsage(item)) + "</p>"; await ChatMessage.create({ speaker: sp, content: txt });
  if (action === "detecteur") { const ids = game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id);
    await ChatMessage.create({ speaker: sp, whisper: ids, content: `<p>🔮 <em>${detecteur(actor, Number(item.getFlag(MOD, "portee")) || 100)}</em><br><span style="font-size:0.75em;opacity:0.6">${t("Objets.secret", { nom: actor.name })}</span></p>` }); }
}
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const actor = app.document; if (actor?.type !== "character") return; const root = racine(html); if (!root) return;
  for (const row of root.querySelectorAll(".item[data-item-id]")) {
    const item = actor.items.get(row.dataset.itemId); if (!item?.getFlag(MOD, "effet") && !item?.getFlag(MOD, "action")) continue;
    const slot = row.querySelector("summary .item-dice") ?? row.querySelector("summary"); if (!slot || slot.querySelector(".cp-use")) continue;
    const b = document.createElement("a"); b.className = "cp-use"; b.style.cssText = "margin-right:6px;font-size:1.2em;cursor:pointer;color:#2a7;";
    b.dataset.tooltip = t("Objets.bouton"); b.innerHTML = `<i class="fas fa-hand-sparkles"></i>`;
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); utiliser(actor, item); }); slot.prepend(b);
  }
});
Hooks.on("renderItemSheetV2", (app, html) => {
  if (!actif()) return; const item = app.document; if (!["weapon", "item", "magic"].includes(item?.type) || !item.isOwner) return;
  const root = racine(html); if (!root) return; const f = section(root, "objet"); if (!f) return;
  const set = (k, v) => item.update({ [`flags.${MOD}.${k}`]: v });
  const num = (k) => { const i = champ(f, t(`Fiche.${k}`), `<input type="number" min="0" style="width:70px" placeholder="—">`); i.value = item.getFlag(MOD, k) ?? ""; i.dataset.tooltip = t(`Fiche.${k}Aide`);
    i.addEventListener("change", async () => { const v = i.value === "" ? null : Number(i.value); await set(k, v); if (k === "ammoMax" && v) await setMunitions(item, Math.min(v, Number(item.getFlag(MOD, "ammo") ?? v))); }); return i; };
  if (item.type === "weapon") { num("ammoMax"); num("ammoCost"); }
  num("armure");
  const sel = champ(f, t("Fiche.lumiere"), `<select><option value="">${t("Fiche.aucune")}</option>${Object.keys(SOURCES).map(k => `<option value="${k}">${t("Lumiere.type." + k)}</option>`).join("")}</select>`);
  sel.value = item.getFlag(MOD, "lumiere") ?? ""; sel.addEventListener("change", () => set("lumiere", sel.value || null));
  num("recharge");
  const ar = champ(f, t("Fiche.rechargeArmes"), `<input type="text" placeholder="${t("Fiche.rechargeArmesAide")}">`); ar.value = item.getFlag(MOD, "rechargeArmes") ?? ""; ar.addEventListener("change", () => set("rechargeArmes", ar.value));
  const ef = champ(f, t("Fiche.effet"), `<textarea rows="2" style="flex:1" placeholder="${t("Fiche.effetAide")}"></textarea>`); ef.value = item.getFlag(MOD, "effet") ?? ""; ef.addEventListener("change", () => set("effet", ef.value));
  const ac = champ(f, t("Fiche.action"), `<select><option value="">${t("Fiche.aucune")}</option><option value="soin">${t("Fiche.actionSoin")}</option><option value="detecteur">${t("Fiche.actionDetecteur")}</option></select>`);
  ac.value = item.getFlag(MOD, "action") ?? ""; ac.addEventListener("change", () => set("action", ac.value));
  const so = champ(f, t("Fiche.soinPortee"), `<input type="text" style="width:70px" placeholder="1d6"><input type="number" style="width:70px" placeholder="100">`);
  const [i1, i2] = so.parentElement.querySelectorAll("input"); i1.value = item.getFlag(MOD, "soin") ?? ""; i2.value = item.getFlag(MOD, "portee") ?? "";
  i1.addEventListener("change", () => set("soin", i1.value)); i2.addEventListener("change", () => set("portee", i2.value === "" ? null : Number(i2.value)));
});
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const a = app.document; if (a?.type !== "opponent" || !a.isOwner) return; const root = racine(html); if (!root) return;
  const f = section(root, "opp"); if (!f) return; const c = champ(f, t("Fiche.humain"), `<input type="checkbox">`);
  c.checked = !!a.getFlag(MOD, "humain"); c.addEventListener("change", () => a.setFlag(MOD, "humain", c.checked));
});
api({ utiliser, soigner, deUsage });
/* Sounds of every actor (character, NPC, creature): "hurt" and "death" files, chosen with Foundry's file browser */
Hooks.on("renderActorSheetV2", (app, html) => {
  if (!actif()) return; const a = app.document; if (!["character", "opponent"].includes(a?.type) || !a.isOwner) return; const root = racine(html); if (!root) return;
  const f = section(root, "sons"); if (!f) return;
  for (const k of ["sonDouleur", "sonMort"]) {
    const i = champ(f, t(`Fiche.${k}`), `<input type="text" placeholder="${t("Fiche.sonDefaut")}"><a class="cp-fp" data-tooltip="${t("Fiche.parcourir")}" style="cursor:pointer"><i class="fas fa-file-audio"></i></a>`);
    const inp = i.parentElement.querySelector("input"); inp.value = a.getFlag(MOD, k) ?? "";
    inp.addEventListener("change", () => a.setFlag(MOD, k, inp.value.trim() || null));
    i.addEventListener("click", () => new foundry.applications.apps.FilePicker.implementation({ type: "audio", current: inp.value, callback: (p) => { inp.value = p; a.setFlag(MOD, k, p); } }).render(true));
  }
});
