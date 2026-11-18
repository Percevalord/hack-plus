/* Official tables of the Cthulhu Hack system (compendium "Tables") and the matching conditions (Out of Action, Insanity, Shock) */
const IDS = { folie: "CFaiCtVZui0V2gMB", horsjeu: "pDyVBhqJAGDDAN6G", choc: "1mzkiIEjvAUUpB5L" };
const NOMS = { folie: /folie|insanity|locura/i, horsjeu: /hors jeu|out of action|fuera de juego/i, choc: /choc|shock|conmoci/i };
const PACKS = () => { const fr = game.i18n.lang === "fr"; return fr ? ["cthack.gametables", "cthack.gametables-en"] : ["cthack.gametables-en", "cthack.gametables"]; };
export async function tableSysteme(k) {
  for (const id of PACKS()) { const p = game.packs.get(id); if (!p) continue;
    const tb = (await p.getDocument(IDS[k]).catch(() => null)) ?? (await p.getDocuments()).find(x => NOMS[k].test(x.name)); if (tb) return tb; }
  return game.tables.find(x => NOMS[k].test(x.name)) ?? null;
}
// Draws the table (chat message) and puts the matching condition on the character (token icon, disadvantage handled by the system)
export async function tirerEtat(actor, k) {
  const tb = await tableSysteme(k); if (!tb) return null;
  const tirage = await tb.draw({ displayChat: true });
  const res = tirage.results?.[0]; const uuid = res?.documentUuid ?? null;
  const item = uuid ? await fromUuid(uuid).catch(() => null) : null;
  if (item && actor.createDefinitionItem) { const d = item.toObject(); delete d._id; d.system.creationDate = new Date().toLocaleDateString(game.i18n.lang); await actor.createDefinitionItem(d); }
  return { nom: res?.name ?? res?.text ?? item?.name ?? "", item, mort: item?.system?.key === "OOA-DEA" };
}
