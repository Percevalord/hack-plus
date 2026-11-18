/* Shared helpers — Hack+ */
export const MOD = "hack-plus";
export const PATH = "modules/hack-plus";
// The "claude-1917" module (scenario Les Enfants des Étoiles) ships its own copy of these rules: if it is active, stay idle.
export const actif = () => !game.modules.get("claude-1917")?.active;
export const gm1 = () => game.users.activeGM?.isSelf;
export const reglage = (k) => game.settings.get(MOD, k);
export const t = (k, data) => data ? game.i18n.format(`CTHP.${k}`, data) : game.i18n.localize(`CTHP.${k}`);
export const LADDER = ["d12", "d10", "d8", "d6", "d4", "0"];
export const baisse = (d) => { const i = LADDER.indexOf(d); return i < 0 ? d : LADDER[Math.min(i + 1, LADDER.length - 1)]; };
export const MELEE = ["", "contact", "contactNear"];
export const estPJ = (a) => a?.type === "character" && !foundry.utils.getProperty(a, "flags.item-piles.data.enabled");   // works without Item Piles installed
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const norm = (s) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, "'").trim();
export const strip = (h) => (h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
export const gms = () => game.users.filter(u => u.isGM).map(u => u.id);
// Sounds: the module ships none (no rights issues). Each sound is a file chosen by the GM in the settings,
// and every actor (character, NPC, creature) can have its own "hurt" and "death" sounds on its sheet.
export const SONS = { "tir-pistolet": "sonPistolet", "tir-fusil": "sonFusil", "tir-rafale": "sonRafale", "tir-shotgun": "sonPompe", "explosion": "sonExplosion", "arme-vide": "sonVide", "recharge": "sonRecharge", "coeur": "sonCoeur" };
export function jouer(src, volume = 0.8) {
  if (!src || !reglage("sons")) return;
  try { foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, true); } catch (e) { console.warn("hack-plus | sound", e); }
}
export const sfx = (cle, volume = 0.8) => jouer(SONS[cle] ? reglage(SONS[cle]) : null, volume);
// hurt / death sound of an actor: its own file, otherwise the default one of the settings (characters or opponents)
export function sonActeur(actor, mort) {
  const propre = actor.getFlag(MOD, mort ? "sonMort" : "sonDouleur"); if (propre) return jouer(propre, 0.85);
  const pj = actor.type === "character"; jouer(reglage(pj ? (mort ? "sonMortPJ" : "sonDouleurPJ") : (mort ? "sonMortMonstre" : "sonDouleurMonstre")), 0.85);
}
export function tokOf(ref) {
  try { if (!ref?.uuid) return null; const d = fromUuidSync(ref.uuid); if (!d) return null;
    if (d.documentName === "Token") return d.object; const a = d.documentName === "Actor" ? d : d.actor;
    return a?.getActiveTokens?.()[0] ?? canvas.tokens.placeables.find(x => x.actor?.id === a?.id) ?? null; } catch (e) { return null; }
}
export const tokSpeaker = (sp) => (sp?.token && canvas.tokens.get(sp.token)) || (sp?.actor && game.actors.get(sp.actor)?.getActiveTokens()[0]) || null;
export const auContact = (a, b) => { const g = canvas.grid?.size ?? 100; return Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) - (a.w + b.w) / 2 <= g * 0.75; };
export const api = (o) => { globalThis.HackPlus = Object.assign(globalThis.HackPlus ?? {}, o); };
export const racine = (html) => html instanceof HTMLElement ? html : html?.[0];
// "Hack+" section appended at the bottom of a sheet
export function section(root, id) {
  if (root.querySelector(`[data-cp-part="${id}"]`)) return null;
  let f = root.querySelector("fieldset.hack-plus");
  if (!f) { f = document.createElement("fieldset"); f.className = "hack-plus";
    f.style.cssText = "margin:8px;padding:6px 8px;border:1px solid #7a6a4f;border-radius:4px;font-size:0.9em";
    f.innerHTML = `<legend style="padding:0 4px;font-weight:bold">Hack+</legend>`;
    const host = root.querySelector(".window-content") ?? root; host.append(f);
    // never squeeze the sheet's own content: everything keeps its height and the window scrolls
    host.style.overflowY = "auto"; for (const c of host.children) c.style.flexShrink = "0"; }
  const part = document.createElement("div"); part.dataset.cpPart = id; f.append(part); return part;
}
export function champ(f, label, html) { const d = document.createElement("div"); d.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin:3px 0";
  d.innerHTML = `<label style="flex:1 1 140px">${label}</label>${html}`; f.append(d);
  for (const e of d.querySelectorAll("select, textarea, input[type=text]")) e.style.cssText += ";flex:1 1 120px;min-width:90px";
  return d.lastElementChild; }
// Abilities are recognised by their system key (same in every language), or by name as a fallback
export const estCapacite = (item, cles, noms) => cles.includes(item.system?.key) || noms.includes(norm(item.name));
