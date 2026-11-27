/* Automatic combat tracker (core book p. 31: no initiative roll; investigators act in the order they choose,
   most opponents act after them). When the GM reveals a hidden opponent on the active scene:
   - no combat yet: a combat starts with every character of the scene, then the opponent (round 1);
   - combat running: the opponent joins at the end of the order.
   The GM can still drag combatants to change the order (Mythos creatures can be moved up: they act at the same time). */
import { gm1, reglage, estPJ, t } from "./cp.mjs";
const fileAttente = []; let occupe = false;
async function rejoindre(td) {
  const sc = td.parent; if (!sc?.active || td.actor?.type !== "opponent" || (td.actor.system?.hp?.value ?? 1) <= 0) return;
  let c = game.combats.find(x => x.scene?.id === sc.id);
  const fin = (cb) => Math.max(0, ...cb.combatants.map(x => x.sort ?? 0)) + 10;
  const debut = (cb) => Math.min(1, ...cb.combatants.map(x => x.sort ?? 0)) - 1;
  const place = (n) => ({ flags: { cthack: { sort: n } } });   // the system sorts the combatants by flags.cthack.sort
  if (!c) {
    c = await Combat.create({ scene: sc.id, active: true });
    const pjs = sc.tokens.filter(x => estPJ(x.actor) && !x.hidden);
    await c.createEmbeddedDocuments("Combatant", [...pjs.map((x, i) => ({ tokenId: x.id, sceneId: sc.id, actorId: x.actorId, ...place((i + 1) * 10) })),
      { tokenId: td.id, sceneId: sc.id, actorId: td.actorId, ...place(1000) }]);
    await c.startCombat();
    return;
  }
  const deja = c.combatants.find(x => x.tokenId === td.id);
  if (deja) { if (deja.hidden) await deja.update({ hidden: false }); return; }
  for (const x of sc.tokens.filter(x => estPJ(x.actor) && !x.hidden && !c.combatants.some(y => y.tokenId === x.id)))   // a character who arrived meanwhile
    await c.createEmbeddedDocuments("Combatant", [{ tokenId: x.id, sceneId: sc.id, actorId: x.actorId, ...place(debut(c)) }]);
  await c.createEmbeddedDocuments("Combatant", [{ tokenId: td.id, sceneId: sc.id, actorId: td.actorId, ...place(Math.max(1000, fin(c))) }]);
  if (!c.started) await c.startCombat();
}
async function vider() { if (occupe) return; occupe = true; try { while (fileAttente.length) await rejoindre(fileAttente.shift()); } catch (e) { console.error("hack-plus | combat", e); } finally { occupe = false; } }
// several opponents revealed together are added one after the other, in a single combat
Hooks.on("updateToken", (td, ch) => { if (ch.hidden !== false || !gm1() || !reglage("combatAuto")) return; fileAttente.push(td); setTimeout(vider, 300); });

// an opponent at 0 HP: "dead" marker on its tokens, marked defeated in the combat (skipped in the order);
// healed back above 0: everything is undone. When every opponent of the combat is down, the GM is told.
const prevenu = new Set();
Hooks.on("updateActor", async (a, ch) => {
  if (!gm1() || !reglage("combatAuto") || a.type !== "opponent") return;
  const hp = foundry.utils.getProperty(ch, "system.hp.value"); if (hp === undefined) return;
  const ko = hp <= 0;
  // token documents (not canvas tokens): works even when the scene is not displayed
  const docs = a.isToken ? [a.token] : game.scenes.contents.flatMap(sc => sc.tokens.filter(x => x.actorLink && x.actorId === a.id));
  for (const tk of docs) {
    try { if (tk.actor && tk.actor.statuses.has("dead") !== ko) await tk.actor.toggleStatusEffect("dead", { active: ko, overlay: true }); } catch (e) {}
    for (const c of game.combats.filter(x => x.scene?.id === tk.parent?.id)) {
      const cb = c.combatants.find(x => x.tokenId === tk.id);
      if (cb && cb.defeated !== ko) await cb.update({ defeated: ko });
      const tous = c.started && c.combatants.filter(x => x.actor?.type === "opponent").every(x => x.defeated || (x.actor?.system?.hp?.value ?? 1) <= 0);
      if (!tous) prevenu.delete(c.id);
      else if (ko && !prevenu.has(c.id)) { prevenu.add(c.id); ui.notifications.info(t("Combat.tousVaincus")); }
    }
  }
});
