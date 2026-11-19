# Hack+  (v1.0.0)

☕ **Hack+ est gratuit.** S'il aide ta table, tu peux le soutenir sur Ko-fi : https://ko-fi.com/percevalord

**Installer dans Foundry :** Modules → Installer un module → coller ce lien de manifeste :
`https://raw.githubusercontent.com/Percevalord/hack-plus/main/module.json`


Module Foundry VTT (v13-v14) pour le système **Cthulhu Hack**. Il automatise les règles du livre. Langues : français, anglais, espagnol (suit la langue choisie dans Foundry).

## Installer
1. Copier le dossier `hack-plus` dans `Data/modules/` (ou dézipper `hack-plus.zip` à cet endroit).
2. Redémarrer Foundry, ouvrir le monde, **Gérer les modules**, cocher **Hack+** (et **Sequencer** pour les effets visuels).
3. Réglages : **Configuration du jeu → Hack+**.

## Automatique
- **Combat automatique** : quand tu révèles un monstre caché, le combat démarre tout seul avec les personnages de la scène
  (pas d'initiative dans Cthulhu Hack : investigateurs d'abord, adversaires ensuite ; ordre modifiable). Chaque monstre révélé ensuite rejoint le combat.
- **Combat** : Force en mêlée, Dextérité à distance, Désavantage à bout portant, riposte du monstre, dégâts appliqués,
  « 1 » naturel = double dégâts, « 20 » naturel = double dégâts subis, armures, sons et effets visuels.
- **Folie passagère** : dès qu'un dé de Santé Mentale baisse, table officielle du système + état sur le pion. Option : règle de **Choc**.
- **Hors Jeu** : à 0 PV ; à la fin du combat, table des Conséquences (1d10), état sur la fiche, 1d4 PV récupérés.
- **Première vue** d'un monstre : test de SM pour chaque personnage présent (une fois par type de créature).
- **Capacités actives** (bouton éclair) : Médecin de terrain, Poussée d'adrénaline, Main sûre automatiques ; les autres comptent
  leurs utilisations. Recharge en fin de combat, toutes les heures, et avec la macro **Nouvelle session**.
- **Nouveau personnage** : bouton dans l'onglet Acteurs (archétype, Sauvegardes tirées selon le livre, 2 capacités à cocher).
- **Statut des joueurs** : colonnes Lumière et Munitions en plus.
- **Musique de combat** : playlist nommée « Combat » (facultatif).
- **Sons** : le module n'en fournit aucun (pas de problème de droits). Tu choisis tes fichiers dans les réglages
  (tirs, arme vide, recharge, cœur, cris par défaut) et chaque fiche (personnage, PNJ, créature) peut avoir
  son propre son « blessé » et « tombe ».

## Sur la fiche d'un objet (section « Hack+ » en bas)
Munitions, balles par tir, armure portée, source de lumière, boîte de cartouches, effet du bouton « Utiliser »
(soin, détecteur de créatures). Sur la fiche d'un monstre : case « Humain ordinaire ».

## Pour les développeurs
`Hooks.on("hackPlus.degats", ctx => …)`, `Hooks.on("hackPlus.tirRate", ctx => …)`, API `HackPlus.*`.
Traductions : `lang/fr.json`, `lang/en.json`, `lang/es.json` (ajouter une langue = copier un fichier et le déclarer dans module.json).

Percou & Claude — 2026
