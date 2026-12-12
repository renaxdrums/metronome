# RENAX — règles d'ergonomie pour l'en-tête (Zone Proto)

Périmètre : l'en-tête sur PC et smartphone. Ne pas changer le moteur audio, les modules ni les thèmes approuvés.

## Architecture des commandes

- Identité du produit : à gauche, immédiatement reconnaissable.
- Essentiel / Pro : choix d'expérience, visible et stable, jamais mélangé aux icônes techniques.
- Accordeur : destination de navigation, libellé visible (« Accordeur »), pas une icône seule.
- Plein écran : action d'affichage, proche des outils mais distincte du sélecteur d'expérience.
- Connexion et réglages : commandes globales groupées à droite.
- PC : une ligne, identité / mode / outils / compte et réglages.
- Smartphone portrait : deux lignes ; identité et compte/réglages en haut ; mode et outils en dessous.
- Smartphone paysage : une ligne si sa largeur le permet, sans sacrifier les outils indispensables.
- DOM et tabulation : respecter le même ordre que l'ordre visuel, y compris au changement de largeur.

## Critères de qualité

- Cibles tactiles : privilégier 44 x 44 px en portrait (WCAG 2.2, 2.5.5, niveau AAA). Le minimum de niveau AA est 24 x 24 px, sous réserves des exceptions prévues.
- Clavier : focus perceptible, ordre logique ; éviter d'animer les interactions fréquentes au clavier.
- Lisibilité : labels explicites lorsque le pictogramme seul risque l'ambiguïté, notamment Accordeur.
- Contrastes, thèmes : réutiliser les variables existantes ; préserver Pulse, Ivoire, Citron et Console.
- Animations : uniquement lorsqu'elles transmettent un état ou un retour. Transition courte sur pression ; respecter prefers-reduced-motion.
- Aucun déplacement n'efface les écouteurs d'événements ni les IDs des boutons existants.
- Les contrôles insérés tardivement (compte Firebase) doivent retrouver automatiquement leur groupe.

## Contrôles d'acceptation

1. Portrait 320, 360 et 390 px : pas de chevauchement ni de défilement horizontal de l'en-tête.
2. Tablette 700/768 px et PC 1280 px : alignements, groupes et ordre cohérents.
3. Paysage tactile (env. 620 x 390) : outils accessibles sans masquer l'espace musical.
4. Compte, réglages, bascule Essentiel/Pro, Accordeur et plein écran : interactions inchangées.
5. Thèmes Pulse / Ivoire / Citron / Console : couleurs et focus lisibles.
6. Les vérifications navigateur sur appareil simulé ne remplacent pas un test sur smartphone réel.

## Références

- Android Developers, Layouts and navigation patterns: https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns
- Apple, Toolbars: https://developer.apple.com/design/human-interface-guidelines/toolbars
- W3C WCAG 2.2, target size: https://www.w3.org/TR/WCAG22/#target-size-enhanced
- Emil Kowalski, emil-design-eng: https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md
