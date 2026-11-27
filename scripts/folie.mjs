/* Temporary insanity (core book p. 35-36): whenever a character's Sanity die drops, the system's official table is drawn
   and the condition is put on the character. Setting "Shock": the Shock table instead. Die down to 0 (failure on d4): permanent madness.
   A script handling the effect itself can pass { hackPlusFolie: false } to actor.update(). */
import { actif, gm1, reglage, LADDER, estPJ, api, t } from "./cp.mjs";
import { tirerEtat } from "./tables.mjs";
// Last known Sanity die of every character, kept on every client: the update can come from a player (his own Sanity roll),
// and "preUpdateActor" only runs on the client that makes the change. The old value also travels in the update options.
const avant = new Map();
const memo = (a) => { if (a?.type === "character") avant.set(a.uuid, a.system.attributes?.sanity?.value); };
Hooks.once("ready", () => { for (const a of game.actors) memo(a); for (const sc of game.scenes) for (const tk of sc.tokens) if (!tk.actorLink) memo(tk.actor); });
Hooks.on("preUpdateActor", (a, ch, opts) => { if (a.type === "character" && foundry.utils.hasProperty(ch, "system.attributes.sanity.value")) opts.hackPlusSanAvant = a.system.attributes?.sanity?.value; });
Hooks.on("createActor", memo);
Hooks.on("createToken", (td) => { if (!td.actorLink) memo(td.actor); });
Hooks.on("updateActor", async (a, ch, opts) => {
  const nd = foundry.utils.getProperty(ch, "system.attributes.sanity.value"); if (nd === undefined || a.type !== "character") return;
  const od = opts?.hackPlusSanAvant ?? avant.get(a.uuid); avant.set(a.uuid, nd);
  if (!actif() || !gm1() || !reglage("folie") || opts?.hackPlusFolie === false || !estPJ(a)) return;
  if (!(LADDER.indexOf(nd) > LADDER.indexOf(od) && LADDER.indexOf(od) >= 0)) return;
  const sp = ChatMessage.getSpeaker({ actor: a });
  if (nd === "0") return ChatMessage.create({ speaker: sp, content: `<p>🕳️ ${t("Folie.definitive", { nom: a.name })}</p>` });
  const choc = reglage("choc");
  await ChatMessage.create({ speaker: sp, content: `<p>🌀 ${t(choc ? "Folie.choc" : "Folie.acces", { nom: a.name, avant: od, apres: nd })}</p>` });
  if (!(await tirerEtat(a, choc ? "choc" : "folie"))) ChatMessage.create({ speaker: sp, content: `<p><em>${t("Folie.tableAbsente")}</em></p>` });
});
// Sanity test rolled by a script: the die drops on 1-2 (insanity follows by itself)
export async function testSM(actor, { pire = false, crans = 1, titre } = {}) {
  const d = actor.system.attributes?.sanity?.value; if (!LADDER.slice(0, 5).includes(d)) return null;
  const r1 = (await new Roll(d).evaluate()).total, r2 = pire ? (await new Roll(d).evaluate()).total : null; const r = r2 === null ? r1 : Math.min(r1, r2);
  const rate = r <= 2; let nd = d; for (let i = 0; rate && i < crans; i++) nd = LADDER[Math.min(LADDER.indexOf(nd) + 1, 5)];
  const det = pire ? ` (${t("Folie.desavantage")} : ${r1} / ${r2})` : "";
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>🧠 <strong>${titre ?? t("Folie.test")}</strong> — ${t("Folie.sm")} ${d}${det} : ${r} — ${rate ? `<strong>${t("Folie.baisse", { de: nd })}</strong>` : t("Folie.tient")}</p>` });
  if (rate) await actor.update({ "system.attributes.sanity.value": nd });
  return { r, rate, nd };
}
api({ testSM });
