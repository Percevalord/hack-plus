/* First sight of a monster: when the GM reveals an opponent (or drops it visible), every character on the scene makes a Sanity test,
   once per kind of creature and per character. Insanity follows. Opponent flagged "ordinary human": no test. */
import { MOD, actif, gm1, reglage, estPJ, sfx, t } from "./cp.mjs";
import { testSM } from "./folie.mjs";
const base = (n) => n.replace(/\s*\(\d+\)\s*$/, "");
async function vue(td) {
  if (!actif() || !gm1() || !reglage("premiereVue")) return; const a0 = td.actor; if (a0?.type !== "opponent" || a0.getFlag(MOD, "humain") || td.hidden) return;
  const k = td.actorId || base(td.name); let n = 0;
  for (const tk of td.parent.tokens.filter(x => estPJ(x.actor))) { const a = tk.actor; if (a.getFlag(MOD, `vus.${k}`)) continue; await a.setFlag(MOD, `vus.${k}`, true);
    if (await testSM(a, { titre: t("PremiereVue.titre", { monstre: base(a0.name) }) })) n++; }
  if (n) sfx("coeur", 1);
}
Hooks.on("updateToken", (td, ch) => { if (ch.hidden === false) setTimeout(() => vue(td), 600); });
Hooks.on("createToken", (td) => { if (!td.hidden && td.parent?.active) setTimeout(() => vue(td), 800); });
