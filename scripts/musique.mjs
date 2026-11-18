/* Combat music: when a combat starts, the scene ambience stops and a track of the combat playlist (setting, "Combat" by default)
   is picked at random; at the end, the ambience comes back.
   Safety net: a shuffle/sequential playlist never stays silent between two tracks. */
import { actif, gm1, reglage } from "./cp.mjs";
const ambiance = (sc) => { const pl = sc?.playlist; if (!pl) return null; const snd = sc.playlistSound ? pl.sounds.get(sc.playlistSound.id ?? sc.playlistSound) : null;
  return { joue: () => snd ? snd.playing : pl.playing, stop: () => snd ? snd.update({ playing: false }) : pl.stopAll(), play: () => snd ? snd.update({ playing: true }) : pl.playSound(pl.sounds.contents[Math.floor(Math.random() * pl.sounds.size)]) }; };
let file = Promise.resolve(), dernier = null;
const musique = (on, sc) => (file = file.then(async () => {
  const nom = reglage("playlistCombat"); const pl = nom ? game.playlists.getName(nom) : null; if (!pl) return; const amb = ambiance(sc);
  try { if (on) { if (amb?.joue()) await amb.stop(); for (const x of pl.sounds) if (x.playing) await x.update({ playing: false });
      const choix = pl.sounds.contents.filter(x => x.id !== dernier || pl.sounds.size < 2); const p = choix[Math.floor(Math.random() * choix.length)]; if (!p) return; dernier = p.id; await pl.playSound(p); }
    else { if (pl.playing) await pl.stopAll(); if (amb && !amb.joue() && !game.combats.some(c => c.started && c.scene?.id === sc?.id)) await amb.play(); } } catch (e) { console.warn("hack-plus | music", e); }
}));
Hooks.on("combatStart", (c) => { if (!actif() || !gm1()) return; musique(true, c.scene ?? canvas.scene); });   // no initiative in Cthulhu Hack
Hooks.on("deleteCombat", (c) => { if (actif() && gm1()) musique(false, c.scene ?? canvas.scene); });
const relance = async (pl, sauf) => { if (!gm1() || !pl || pl.sounds.some(s => s.playing)) return; if (![CONST.PLAYLIST_MODES.SEQUENTIAL, CONST.PLAYLIST_MODES.SHUFFLE].includes(pl.mode)) return;
  const l = pl.sounds.contents.filter(s => s.id !== sauf || pl.sounds.size < 2); if (l.length) await pl.playSound(l[Math.floor(Math.random() * l.length)]); };
Hooks.on("preUpdatePlaylistSound", (ps, ch) => { if (!actif() || ch.playing !== false || !ps.playing) return; const s = ps.sound;
  ps._cpFin = !!(s && (!s.playing || (Number.isFinite(s.duration) && s.duration > 0 && s.currentTime >= s.duration - 2.5))); });
Hooks.on("updatePlaylistSound", (ps, ch) => { if (!actif() || ch.playing !== false || !ps._cpFin) return; ps._cpFin = false; setTimeout(() => relance(ps.parent, ps.id), 2500); });
