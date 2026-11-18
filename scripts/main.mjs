/* Hack+ — entry point: settings, then rules */
import { MOD, actif, t } from "./cp.mjs";
import "./folie.mjs";
import "./combat.mjs";
import "./munitions.mjs";
import "./lumieres.mjs";
import "./objets.mjs";
import "./capacites.mjs";
import "./musique.mjs";
import "./premiere-vue.mjs";
import "./horsjeu.mjs";
import "./generateur.mjs";
import "./statut.mjs";
import "./combat-auto.mjs";

// "Support" button in the module settings: opens the Ko-fi page
class Soutien extends foundry.applications.api.ApplicationV2 { render() { window.open("https://ko-fi.com/percevalord", "_blank"); return this; } }
Hooks.once("init", () => {
  game.settings.registerMenu(MOD, "soutien", { name: "CTHP.Soutien.name", hint: "CTHP.Soutien.hint", label: "CTHP.Soutien.label", icon: "fas fa-mug-hot", type: Soutien, restricted: false });
  const R = (k, type, def, extra = {}) => game.settings.register(MOD, k, { name: `CTHP.Settings.${k}.name`, hint: `CTHP.Settings.${k}.hint`, scope: "world", config: true, type, default: def, ...extra });
  R("combatAuto", Boolean, true);
  R("degatsAuto", Boolean, true);
  R("riposteDistance", Boolean, true);
  R("folie", Boolean, true);
  R("choc", Boolean, false);
  R("horsJeu", Boolean, true);
  R("premiereVue", Boolean, true);
  R("lampesMinutes", Number, 15);
  R("playlistCombat", String, "Combat");
  R("sons", Boolean, true);
  R("vfx", Boolean, true);
  // sound files chosen by the GM (the module ships no sound)
  for (const k of ["sonPistolet", "sonFusil", "sonRafale", "sonPompe", "sonExplosion", "sonVide", "sonRecharge", "sonCoeur", "sonDouleurPJ", "sonMortPJ", "sonDouleurMonstre", "sonMortMonstre"]) R(k, String, "", { filePicker: "audio" });
});
Hooks.once("ready", () => console.log(actif() ? "hack-plus | ready" : "hack-plus | idle: module claude-1917 is active in this world"));
