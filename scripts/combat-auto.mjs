/* Automatic combat tracker (core book p. 31: no initiative roll; investigators act in the order they choose,
   most opponents act after them). When the GM reveals a hidden opponent on the active scene:
   - no combat yet: a combat starts with every character of the scene, then the opponent (round 1);
   - combat running: the opponent joins at the end of the order.
   The GM can still drag combatants to change the order (Mythos creatures can be moved up: they act at the same time). */
import { gm1, reglage, estPJ } from "./cp.mjs";
const fileAttente = []; let occupe = false;
async function rejoindre(td) {
  const sc = td.parent; if (!sc?.active || td.actor?.type !== "opponent" || (td.actor.system?.hp?.value ?? 1) <= 0) return;
  let c = game.combats.find(x => x.scene?.id === sc.id);
  const fin = (cb) => Math.max(0, ...cb.combatants.map(x => x.sort ?? 0)) + 10;
  if (!c) {
    c = await Combat.create({ scene: sc.id, active: true });
    const pjs = sc.tokens.filter(x => estPJ(x.actor) && !x.hidden);
    await c.createEmbeddedDocuments("Combatant", [...pjs.map((x, i) => ({ tokenId: x.id, sceneId: sc.id, actorId: x.actorId, sort: i * 10 })),
      { tokenId: td.id, sceneId: sc.id, actorId: td.actorId, sort: 1000 }]);
    await c.startCombat();
    return;
  }
  const deja = c.combatants.find(x => x.tokenId === td.id);
  if (deja) { if (deja.hidden) await deja.update({ hidden: false }); return; }
  for (const x of sc.tokens.filter(x => estPJ(x.actor) && !x.hidden && !c.combatants.some(y => y.tokenId === x.id)))   // a character who arrived meanwhile
    await c.createEmbeddedDocuments("Combatant", [{ tokenId: x.id, sceneId: sc.id, actorId: x.actorId, sort: -10 }]);
  await c.createEmbeddedDocuments("Combatant", [{ tokenId: td.id, sceneId: sc.id, actorId: td.actorId, sort: Math.max(1000, fin(c)) }]);
  if (!c.started) await c.startCombat();
}
async function vider() { if (occupe) return; occupe = true; try { while (fileAttente.length) await rejoindre(fileAttente.shift()); } catch (e) { console.error("hack-plus | combat", e); } finally { occupe = false; } }
// several opponents revealed together are added one after the other, in a single combat
Hooks.on("updateToken", (td, ch) => { if (ch.hidden !== false || !gm1() || !reglage("combatAuto")) return; fileAttente.push(td); setTimeout(vider, 300); });
