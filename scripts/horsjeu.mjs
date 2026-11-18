/* Out of Action (core book p. 9): at 0 HP the character is Out of Action. Once out of danger (end of combat, or at once
   outside combat) the official Consequences table (1d10) is drawn and the condition put on the character; survivors recover 1d4 HP. */
import { MOD, actif, gm1, reglage, estPJ, api, t } from "./cp.mjs";
import { tirerEtat } from "./tables.mjs";
export async function consequences(actor) {
  if (!actor.getFlag(MOD, "horsJeu")) return; await actor.unsetFlag(MOD, "horsJeu"); const sp = ChatMessage.getSpeaker({ actor });
  await ChatMessage.create({ speaker: sp, content: `<p>🩸 ${t("HorsJeu.horsDanger", { nom: actor.name })}</p>` });
  const r = await tirerEtat(actor, "horsjeu"); if (!r) return ChatMessage.create({ speaker: sp, content: `<p><em>${t("Folie.tableAbsente")}</em></p>` });
  if (r.mort) { for (const tk of actor.getActiveTokens()) try { await tk.actor.toggleStatusEffect("dead", { active: true, overlay: true }); } catch (e) {} return; }
  const soin = await new Roll("1d4").evaluate(); const nv = Math.min(actor.system.hp.max, (actor.system.hp.value || 0) + soin.total);
  await actor.update({ "system.hp.value": nv });
  ChatMessage.create({ speaker: sp, content: `<p>${t("HorsJeu.survit", { nom: actor.name, pv: soin.total, total: nv })}</p>` });
}
const enCombat = (a) => game.combats.some(c => c.started && c.combatants.some(x => x.actor?.id === a.id));
Hooks.on("updateActor", async (a, ch) => {
  if (!actif() || !gm1() || !reglage("horsJeu") || !estPJ(a)) return; const hp = foundry.utils.getProperty(ch, "system.hp.value"); if (hp === undefined) return;
  if (hp <= 0 && !a.getFlag(MOD, "horsJeu")) { await a.setFlag(MOD, "horsJeu", true); const c = enCombat(a);
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }), content: `<p>🩸 ${t("HorsJeu.tombe", { nom: a.name })}${c ? " " + t("HorsJeu.finCombat") : ""}</p>` });
    if (!c) setTimeout(() => consequences(a), 1500); }
  else if (hp > 0 && a.getFlag(MOD, "horsJeu") && !enCombat(a)) await a.unsetFlag(MOD, "horsJeu");
});
Hooks.on("deleteCombat", async (c) => { if (!actif() || !gm1() || !reglage("horsJeu")) return;
  for (const a of c.combatants.map(x => x.actor).filter(a => estPJ(a) && a.getFlag(MOD, "horsJeu"))) await consequences(a); });
api({ consequencesHorsJeu: consequences });
