# Chord Scales Machine

Application web d'entraînement et de jam autour des accords et des gammes : un mode **Entraînement** (accord → gammes à jouer, intervalles, notes, portée, écoute) et un mode **Jam** (grille d'accords, orchestre qui accompagne, styles, reprises, impression).

Pas de serveur ni de compilation : ouvrir `index.html` (à la racine) dans le navigateur suffit. **Plus aucune connexion Internet n'est nécessaire** : les deux bibliothèques (**Soundfont-player** pour le son, **VexFlow** pour la portée), la police Kalam et les échantillons d'instruments sont dans le dossier `app/`. Publiée sur un site (GitHub Pages), l'appli s'installe et marche **hors ligne** (voir la section « Mode hors ligne »).

---

## 1. Comment le projet est organisé

```
racine/
├── index.html            ← la seule page, à la racine
├── sw.js                 ← service worker (mode hors ligne) : doit rester à la racine
├── manifest.webmanifest  ← nom, icônes et couleurs de l'appli installée
└── app/                  ← tout le reste (modules, styles, sons, tests, README, package.json)
```

Les commandes `npm` se lancent **depuis le dossier `app/`** (`cd app`). Dans `index.html`, les chemins commencent par `app/` (exemple : `<script src="app/grid/transport.js">`). Dans la suite de ce document, les chemins de modules (`grid/transport.js`…) sont donnés **relativement à `app/`**.

`index.html` contient la page (HTML) et les deux « moteurs » qui font le lien entre l'écran et la logique. Toute la logique qui se calcule sans écran ni son est dans des **modules** (un fichier = une responsabilité), chacun avec son fichier de test.

| Dossier / fichier | Rôle |
|---|---|
| `index.html` | La page, la classe `JamEngine` (mode Jam) et la classe `ChordScaleApp` (Entraînement + application) : création des éléments, clics, son, horloge |
| `theory.js` | Théorie musicale : noms de notes, orthographe, accords, gammes, notes à éviter / cibles |
| `band-patterns.js` | Données des motifs rythmiques de l'orchestre |
| `audio-config.js` | Constantes audio (octave de lecture, niveau master…) |
| `band/` | Orchestre de la Jam : un fichier par famille de styles (`swing-plan`, `pop-plan`, `rock-plan` pour les couches et styles rock, `latin-plan`, `cuban-plan`, `salsa-plan` pour la salsa, `afrocuban-plan` pour les rythmes cubains (son montuno, cha-cha-chá, bolero, guajira, danzón, rumba guaguancó), `brass-plan`, `balkan-plan`, `cumbia-plan`, `manouche-plan` pour le jazz manouche (pompe, contrebasse, guitare solo, violon), `africa-plan` pour l'orchestre Afrique (afrobeat, highlife, rumba congolaise, soukous, benga, mbaqanga : guitares électriques à l'ampli clair, basse électrique, batterie et percussions, orgue et section de cuivres selon le rythme), `piazzolla-plan`, `classic-plan`, `guitar-plan` pour la guitare classique seule, `flamenco-plan` pour le toque flamenco de cette même guitare, `cantautor-plan` pour la guitare grattée de la chanson à texte (rythme `g-cantautor` : basse au pouce, coups grattés sur quatre niveaux de densité, sans percussions), `neige-plan` pour l'ostinato relevé sur « Neige » d'Airelle Besson (rythme `g-neige` : basse en pédale sur les temps 2 et 3, deux notes de l'accord juste au-dessus, syncope sur le « 4 e » ; mesures binaires seulement), `baden-plan` pour le violão brésilien à la Baden Powell (rythme `g-baden` : pouce en surdo, pincés et abafados en doubles-croches, ligne chromatique, riffs, virada, agogô et ganzá discrets ; style de grille « Afro-samba »), `brasil-plan` pour cinq rythmes de l'orchestre Brasil, chacun avec la formation de son genre (`br-choro` : regional de choro — cavaquinho, violão 7 cordas et ses baixarias, pandeiro, sans contrebasse, le curseur « Basse » devenant « Violão 7 » ; `br-partido` : partido alto — cavaquinho sur la figure du partido, violão 7 cordas, pandeiro, surdo, palmas ; `br-baiao` : baião / forró — sanfona (accordéon) et ses phrases en tierces, zabumba et bacalhau, triangle, contrebasse ; `br-cancao` : samba-canção — violão en batida lente ou arpejo, contrebasse, percussions douces ; `br-sambajazz` : samba-jazz — piano, contrebasse, batterie ; styles de grille Choro, Partido alto, Baião, Samba-canção, Samba-jazz), mesures 2/3 temps et ternaires), `mexico-plan` pour l'orchestre Mexique, sans cuivres (`mx-jarocho` : son jarocho — jaranas, requinto, leona, zapateado ; `mx-huapango` et `mx-polka` : ensemble norteño — accordéon, bajo sexto, basse électrique, batterie ; `mx-bolero` : trío romántico — requinto, guitares, guitarrón, maracas et bongó ; `mx-ranchera` : guitarrón, vihuela, guitare et requinto du mariachi sans trompettes ni violons ; le rythme joué suit la mesure, `mexicoGroove`), lignes de basse, choix par phrase (`phrase-plan`), états de départ (`band-state`), utilitaires (`band-helpers`), orchestres personnalisés (`band-presets`), **catalogue des orchestres** (`band-catalog` : formations et rythmes que chacune sait jouer, noms affichés, listes Formation / Rythme du pop-up Orchestre ; voir « Orchestres, rythmes et styles » ci-dessous) |
| `grid/` | La grille d'accords : ordre de lecture et reprises (`play-order`), mécanique de lecture (`transport`), édition (`edit-ops`, dont `setMeasureNote` : annotation d'une mesure, portée par son bloc comme une fonction tonale), génération (`generation`), lecture harmonique (`harmony` ; « V/x » et « subV/x » se lisent dans les accords eux-mêmes (`secondaryDominantReading`) : `harmonicFunction` n'est qu'un rôle interne du générateur, ni lu pour l'affichage ni exporté ; accord pivot : étiquette double « ii = iv », à gauche le degré dans la tonalité quittée, à droite dans la nouvelle, avec le marqueur `modKey` de la nouvelle tonalité ; `convertFnLabel` réécrit chaque moitié selon le mode de sa tonalité ; texte libre : `fnLabel` accompagné de `fnFree: true`, 12 caractères, jamais converti, ne module que si `modKey` est choisi à part), synchronisation des sauvegardes entre appareils (`saved-sync` : facultative, rien ne change sans réglage ; fichier au format de la copie de sécurité, version 2, avec la date de chaque grille (`savedAt`), les suppressions (`deleted`) et les dossiers créés / supprimés (`folderMeta`) ; fusion dans les deux sens où la version la plus récente l'emporte, deux contenus sans date gardés sous « Nom (conflit) » ; chaque changement local est noté par `svsTrack`, appelé par `_writeSavedLibrary` dans `localStorage` « jamSyncMeta » ; deux accès au fichier : « avec un fichier » (lire puis réenregistrer soi-même, iCloud Drive…) ou « automatique avec GitHub » (`ghsSyncCycle` : dépôt privé, jeton fine-grained « Contents : read and write » gardé dans « jamSyncGithub », à l'ouverture, après chaque sauvegarde, au retour dans l'appli et toutes les 2 minutes ; un code de configuration `chordscales-sync:` permet de l'activer sur un autre appareil)), bibliothèque des sauvegardes (`saved-library` : dossiers — un seul niveau, champ `folder` de chaque sauvegarde et liste `jamSavedGridFolders` pour les dossiers vides —, recherche filtrante sans accents ni casse sur le nom de la grille et de son dossier, copie de sécurité de toutes les sauvegardes en un seul fichier `chord-scales-sauvegardes-AAAA-MM-JJ.json` au format `chord-scales-saved-grids`, restaurée par ajout sans rien écraser ni dupliquer), sauvegarde/import/export (`grid-format` : l'export d'une grille en .json se choisit en « Complète », « Grille seule » ou « Personnalisée », avec cases pour l'analyse fonctionnelle, les annotations, les parties, les gammes, la tonalité, le tempo, l'orchestre et le mixage ; accords, reprises et signature rythmique sont toujours exportés ; il lit aussi les annotations : `note` par bloc et `notes` pour toute la grille ; `sanitizeNoteHtml` ne garde que le texte, le gras / italique / souligné / barré, la taille, la police (liste fermée `NOTE_FONTS`), la couleur, le surlignage, l'alignement, les puces les portées éditables (`NOTE_MAX_STAVES` = 8 par annotation, avec leur décalage `data-pos`), les blocs d'accords (`data-chords`, `NOTE_MAX_CHORDS` = 12) et les cadres de dessin (`data-draw`, `NOTE_MAX_DRAWS` = 6 : leurs traits pèsent dans la limite de 2000 / 8000 caractères), jusqu'à 2000 caractères par mesure et 8000 pour la grille ; tout le reste, y compris le code, est supprimé) |
| `audio/` | Calcul des notes jouées (`note-events`, `practice-notes`), synthèse des percussions (`drum-synths`, dont le kit rock, et la zabumba, le bacalhau et le triangle du baião), synthèse de l'ampli de guitare, de l'orgue et des cordes (`rock-synths`), fichier WAV de l'export du son (`wav-export`), adresses locales des sons (`local-soundfonts`) et lecteur des cuivres Virtual Playing Orchestra (`vpo-brass`) |
| `styles/` | Les styles musicaux : **fiche de chaque style** (`style-registry` : orchestre, rythme, tempo, mesure, gammes, tonalité, longueur, réharmonisation), métadonnées déduites (`style-meta`), outils (`toolkit`), un générateur de grille par style (`style-builders`) |
| `ui/` | Ce qu'il faut afficher, sans DOM : grille (`grid-view`), chemins harmoniques de la grille (`harmony-paths` : liens V → I, subV → I, ii–V, ii–subV et enchaînements de mineurs par quinte trouvés dans les accords, puis tracés SVG par ligne), cartes de gammes (`scale-cards`), éditeur de mesure (`measure-editor`), sélecteur d'accord de l'Entraînement (`chord-picker` : le même que l'éditeur de mesure — Construire / Catalogue, mêmes classes `jm-*` et mêmes règles — mais fixe dans la colonne de gauche ; un test vérifie que ses blocs sont identiques à ceux du Jam), onglet Harmonisation de l'Entraînement (`scale-harmony` : accords de chaque degré d'une gamme, par tierces superposées pour les gammes de 7 notes, sinon accords contenus dans la gamme ; clic sur une case = accord plaqué, « >> » = arpège, et l'accord choisi s'affiche en haut de la carte avec ses notes), onglet Carte de l'Entraînement (`scale-map` : toutes les gammes de sept notes harmonisées qui contiennent l'accord choisi — fondamentale dans la gamme, toutes les notes de l'accord dans la gamme, même structure tierce / quinte / septième que l'accord du degré — avec son chiffrage et sa fonction tonale (tonique I-III-VI, sous-dominante II-IV, dominante V-VII), de la gamme la plus courante à la moins courante ; l'ordre est la liste `SM_SCALE_ORDER`, d'où l'on peut retirer une gamme ; l'accord cherché s'écrit en noir sur fond blanc avec son chiffrage en rouge, comme sur la grille Jam ; mode entonnoir : des accords supplémentaires sélectionnés, de même forme sur un gris de plus en plus soutenu, ne laissent que les gammes qui les contiennent tous), pastilles (`pastilles` : Intervalles en tensions vues depuis l'accord — b9, 9, 11, 13, octave 8 — comme dans le Jam, ou en degrés de la gamme — 1 b2 b3 4 b5 5 b6 b7, octave 1 — par `intervalStyle: 'degrees'`, choix par défaut de l'Entraînement, bouton Degrés / Tensions), portée (`staff-model`), notation des mélodies courtes des annotations (`staff-notes` : format texte (`clé,mesure,armure[,taille %][,puN][,bpmN][,swN];notes` : `puN` = levée de N notes, `bpmN` = tempo de lecture, `swN` = swing en % ; tuplets écrits `(3 8:c4 8:d4 8:e4)`), rythme, levée, tuplets (vraies notes), groupes de notes liées (ligatures), découpage en mesures, hauteurs, lecture avec tempo et swing ; `staff-editor` : dessin VexFlow (plein format en édition, cadre resserré au repos) et édition souris / clavier / tactile, crayon ✎ pour entrer / sortir de l'édition, tracé « Real Book », bloc posé à sa place sur le canevas de la zone (`data-at="x,y"`, cadre caché par `data-border="0"`), copier / couper / coller ; marqueur de presse-papiers `[portée@x,y!:…]` (place, et `!` si le cadre est caché) ; `staff-notes` donne aussi le format `L,E` des cadres de texte), canevas des annotations (`annot-canvas` : chaque zone est un canevas où les blocs ont chacun leur place, indépendants et pouvant se recouvrir ; sélection de plusieurs blocs par clic, Maj / ⌘ / Ctrl, rectangle ou ⌘A, déplacement de groupe, repères d'alignement et aimant léger, zoom de la zone (50 à 300 %, en lecture comme en édition : les places restent celles du canevas à 100 %, la conversion se fait dans `pointOf` / `placeAt`) — fonctions pures testées sans navigateur : `acSnap`, `acFreeSpot`, `acEmptySpot` (place vierge d'un nouveau bloc, de préférence dans la partie visible), `acZoomStep`, `acZoomWheel`, `acZoomOffset`, `acZoomScroll`, `acZoomOf`… ; chaque zone a un crayon « mode édition » à côté de son titre : hors édition les blocs sont figés et la zone se lit avec zoom, en édition ils se déplacent, avec crayons et outils visibles), blocs d'accords jouables (`chord-notes` : format `b|a[,bpmN][,swN][,inX]|fondamentale~accord~temps|…`, symboles, notes plaquées ou arpégées, plan de lecture au tempo, swing et instrument du bloc — à défaut ceux de la jam ; `chord-block` : bloc `annot-chords`, fenêtre d'édition déplaçable avec le sélecteur de `chord-picker` — un clic sur le nom d'un accord le joue ; plaqué ou arpégé se choisit hors édition : ▶ à droite du bloc le joue plaqué, le chevron au-dessus (au survol) en arpèges, et chaque domino porte son chevron pour jouer son accord en arpège), cadres de dessin libre (`draw-notes` : format `L,H[,fond]|couleur.épaisseur:x,y,dx,dy,…[~pression]`, plus `rrggbb@contours` pour un remplissage, lissage, gomme partielle, remplissage d'une forme fermée (outil « Remplir »), mise à l'échelle ; `draw-block` : bloc `annot-draw`, fond transparent par défaut (sans cadre visible), fenêtre d'outils déplaçable et repliable en bandeau « ▾ Réduire » pour dessiner sur téléphone, défilement de la page bloqué pendant qu'on dessine au doigt ou au stylet sur iPad / iPhone), cadres de texte des annotations (`text-frame` : bloc `annot-frame` où l'on écrit — on n'écrit jamais hors d'un cadre —, redimensionnable en tirant sur ses bords et ses coins — le contenu suit, car tirer change l'échelle d'affichage `E` de 25 à 400 % sans changer la mise en page du texte, de largeur `L`), barre de mise en forme des annotations — par défaut seulement les boutons Texte, Portée, Dessin, Accords, les réglages du texte n'apparaissant qu'avec un cadre de texte choisi, et un bouton Supprimer quand un bloc est choisi (aussi au doigt) — et boutons de disposition des blocs — aimant, cadre visible / caché, premier plan, arrière-plan (`annot-bar`) ; le crayon ✎ et le ▶ des blocs sont posés à droite du bloc, dans une marge réservée de 36 px (`AC_GUTTER`), jamais dans son espace, hauteur du panneau du bas (`annot-resize` : poignée présente dans tous les onglets ; pour les onglets de gammes, jam arrêtée seulement, dans les deux sens et avec un réglage séparé — onglet Annotations — l'onglet ouvert au démarrage du mode Jam —, sur écran de 1024 px et plus, jam lancée ou non, la grille garde sa taille et les deux zones prennent toute la place jusqu'au bas de la fenêtre ; la poignée en haut des annotations les tire vers le haut et la grille rétrécit d'autant, sans descendre sous une ligne, en défilant (et en suivant la lecture pendant la jam) ; glisser, flèches ↑ ↓ (Maj = pas de 50), Début / Fin, double-clic = position normale ; `arzLayout` calcule le partage, posé sur les variables CSS `--jam-row1-h` (rangée de la grille et de la colonne de réglages, qui défile alors si besoin) et `--jam-annot-play-h` (zones, pendant la jam) de `#view-jam` ; recalculé au lancement et à l'arrêt de la jam, en changeant d'onglet, au retour du plein écran, quand le panneau des antisèches est réaffiché, quand la fenêtre change de taille et, hors jam, après chaque rendu de la grille ; le tirage est gardé dans `localStorage` « jamAnnotPull »), accords affichés (`chord-display`), écran Entraînement (`training-view`) |
| `tools/` | Contrôles de cohérence du projet (`project-check.test.js`) et du mode hors ligne (`sw-check.test.js`) |
| `e2e/` | Tests dans un vrai navigateur : appli complète (`app.e2e.js`) et mode hors ligne (`offline.e2e.js`) |
| `vendor/` | Bibliothèques tierces, copiées telles quelles : `soundfont-player.min.js` 0.12.0, `vexflow-petaluma.js` 4.2.2 |
| `sounds/` | Échantillons d'instruments (~35 Mo) : banques FluidR3_GM et MusyngKite, lues par `audio/local-soundfonts.js` ; dossier `sounds/VPO/` : cuivres du Brass band (trompette, cor, trombone, tuba) et cordes frottées du quinteto de tango (violon tenu et spiccato, contrebasse à l'archet) (~2,6 Mo), lus par `audio/vpo-brass.js` (voir `sounds/VPO/LISEZMOI.txt`) |
| `fonts/`, `icons/`, `licenses/` | Police Kalam (sous-ensemble latin), icônes de l'appli installée, licences des éléments tiers |
| `offline.js` | Enregistre le service worker et affiche la petite pastille « Sons hors ligne : x/13 » |
| `style.css`, `tailwind-built.css` | Styles de la page |
| `TESTS.md` | Commandes de test et liste de contrôle manuelle |

---

## 2. La règle d'or

> **La logique va dans un module testable. Le moteur d'`index.html` ne fait que « coller » : lire l'état, appeler le module, écrire dans le DOM, jouer le son.**

Un module ne touche jamais au DOM, à Web Audio ni à `this` du moteur. Il reçoit ce dont il a besoin en paramètres et renvoie des données (texte HTML, liste de notes, nouvelle position, etc.). Le moteur applique le résultat.

Exemples :
- `ui/staff-model.js` calcule *quelles notes dessiner* ; `renderVexFlowStaff` les dessine avec VexFlow.
- `grid/transport.js` décide *où en est la lecture après un temps* ; `tick()` programme le son et l'affichage.
- `audio/note-events.js` renvoie des « notes à jouer » (`{noteStr, when, opts}`) ; le moteur appelle `instrument.play(...)`.

---

## 3. Comment modifier quelque chose

1. **Trouver où ça vit.** Le comportement musical ou le calcul est presque toujours dans un module (voir le tableau). Le clic, le DOM, le son sont dans `index.html`.
2. **Modifier le module** et son test (`xxx.test.js` à côté). Écrire d'abord le test qui échoue si vous corrigez un bug, puis la correction.
3. **Lancer `npm test`** (depuis `app/`). Tout doit rester vert (`fail 0`).
4. **Ouvrir l'appli** et essayer à l'écran / à l'oreille ce qui a changé.
5. **Avant de considérer que c'est fini :** `npm run test:e2e` (si installé) et la liste de `TESTS.md`.

### Ajouter un nouveau module

1. Créer `app/dossier/mon-module.js` avec cette forme (modèle utilisé partout dans le projet) :

   ```js
   // dossier/mon-module.js — ce que fait le module, en une phrase, sans DOM.
   // Chargé par index.html via <script src="app/dossier/mon-module.js"> et testé par dossier/mon-module.test.js.

   // Dépendances : globales dans le navigateur, require sous Node.
   if (typeof uneFonction === 'undefined' && typeof require === 'function') {
       var { uneFonction } = require('../autre-module.js');
   }

   function maFonction(parametres) {
       // calcul pur : renvoie des données
   }

   if (typeof module !== 'undefined' && module.exports) {
       module.exports = { maFonction };
   }
   ```

2. Ajouter `<script src="app/dossier/mon-module.js"></script>` dans `index.html`, **après** les modules dont il dépend.
3. Créer `app/dossier/mon-module.test.js` (voir n'importe quel `*.test.js` comme exemple).
4. Dans `index.html`, appeler `maFonction(...)` depuis le moteur.
5. `npm test` : le contrôle de cohérence vérifie que le fichier est bien chargé par la page, qu'il a son test et qu'aucun nom n'est en double.

---

## 4. Les pièges de ce projet

- **Scripts classiques, pas de modules ES.** Tous les fichiers partagent les mêmes noms globaux. Deux `const`, `let` ou `class` de même nom dans deux fichiers = erreur de syntaxe = **page blanche**. Pour importer une constante d'un autre fichier, lui donner un nom propre au module (exemples : `STAFF_T`, `PAST_T`, `PRACTICE_OCT`). Les fonctions importées utilisent le schéma `if (typeof f === 'undefined' && typeof require === 'function') { var { f } = require(...) }`. Attention : un `var` est global même à l'intérieur d'un bloc `if (typeof … require …) { var { X } = require(...) }` ; on ne l'emploie donc que pour des **fonctions**, jamais pour une constante d'un autre fichier (sinon conflit avec son `const` : page blanche). Le test `tools/project-check.test.js` signale ce problème.
- **L'ordre des `<script>` compte.** Un module doit être chargé après ceux dont il dépend.
- **Le hasard est consommé dans un ordre précis.** Les générateurs d'orchestre appellent `Math.random` dans un ordre donné ; changer cet ordre change la musique produite pour une même graine. Si vous réorganisez du code qui utilise le hasard, vérifiez que l'ordre des appels est le même.
- **Les blancs dans les gabarits HTML comptent.** Les chaînes HTML (gabarits entre accents graves) sont comparées telles quelles par les tests ; ne réindentez pas leur contenu sans raison.
- **`tailwind-built.css` est déjà compilé.** Une classe Tailwind qui n'y figure pas n'aura aucun effet à l'écran. Pour une couleur ou une taille nouvelle, utilisez un style en ligne (`style="..."`) comme le font déjà les pastilles, ou régénérez le CSS.
- **Les dossiers du projet** ne doivent pas contenir de « : » dans leur nom (le Finder les affiche comme « / »).
- **Le son démarre après un premier clic** (règle des navigateurs). Un test automatique ne peut pas juger la qualité du son : c'est à vous de l'écouter.
- **Après une modification, rechargez la page en vidant le cache** (`Cmd + Maj + R`), sinon le navigateur peut garder d'anciens fichiers `.js`.

---

## 4 bis. Orchestres, rythmes et styles

Trois notions, rassemblées dans `band/band-catalog.js` :

- **Formation** (`BAND_FORMATIONS`) : l'orchestre, c'est-à-dire la valeur de `bandStyle` dans le moteur (Jazz, Pop-Rock, Brasil, Cuba, Classique, Guitare, Brass, Balkans, Cumbia, Tango nuevo, Afrique, Jazz manouche), avec la liste des **rythmes imposés** qu'elle sait jouer. Un rythme mémorisé (`_bandGroove`) qui n'est pas dans la liste de la formation active est ignoré (`getEffectiveGroove` → `bandEffectiveGroove`).
- **Rythme** : une façon de jouer imposée (bossa, salsa, soleá, punk, highlife, choral, sevdah…). Sans rythme, chaque formation a son jeu par défaut.
- **Pop-up Orchestre : deux listes.** « Formation » (`BAND_FORMATION_ORDER`, `BAND_FORMATION_LABELS`) choisit les musiciens ; « Rythme » (`bandGrooveSelect`) propose « Auto » (ce que la formation joue sans rythme imposé, `BAND_AUTO_LABELS`) puis les rythmes de la formation (`BAND_GROOVE_LABELS`). Elle est grisée pour Jazz et Cumbia ; l'orchestre Afrique n'a pas d'« Auto » (il joue le highlife). Chaque choix passe par une **entrée** de `BAND_MENU` et par `chooseBandStyle` : une formation seule, ou un couple formation + rythme. Les entrées marquées `tempo` posent la signature et le tempo du style de grille du même nom (`STYLE_TEMPO_METER`), sauf si ce couple est déjà actif ; les autres (milonga lyrique, baroque, choral, sevdah, tsifteteli) imposent seulement le rythme. « Auto » efface le rythme ; choisir de nouveau la formation active ne change rien. Choisir une autre formation efface certains rythmes et en garde d'autres (`bandGrooveAfterPlainChoice`, comportement d'origine conservé). Rythmes sans libellé, donc absents de la liste : `afro` (c'est déjà le jeu par défaut de Cuba), `tango` et `piazzolla` (anciens rythmes de l'orchestre Brasil, relus dans les anciens fichiers).

- **Instruments des pupitres** (listes « Harmonie » et « Basse » du pop-up). Seul le **timbre** change : la formation écrit les mêmes notes (voicings, rythme, durées) et un autre instrument les joue. « Auto » = l'instrument d'origine, chemin de jeu strictement inchangé. Choix par formation (`bandInstruments` du moteur, `{ swing: { harmony: 'organ' } }`), enregistré avec la grille (`orchestration.instruments`, avec l'orchestre à l'export) ; le curseur de volume prend le nom de l'instrument choisi. Catalogue : `BAND_INSTRUMENTS`, `bandNativeInstrument` (instrument d'origine, `null` = pupitre non réglable), `bandInstrumentChoice`, `bandInstrumentSelect`, `bandSetInstrument`, `bandSanitizeInstruments`.
  - Harmonie : piano, piano électrique, orgue, guitare nylon, guitare électrique, accordéon. Réglable pour Jazz, Pop-Rock (la partie de piano ; les couches guitare / orgue / cordes ne bougent pas), Brasil, Cuba, Classique, Guitare, Balkans, Cumbia ; pas pour les sections (Brass band, quinteto, Afrique). Moteur : `_harmonySwap` en tête de `playPianoHit`, `playGuitarHit`, `playClassicalGuitarHit`, `playAccordionHit` (notes calculées par la fonction de l'instrument d'origine, jouées par `_harmonyInst`). Depuis l'accordéon, une seule anche est gardée (recentrée, +40 % de niveau). Orgue, piano électrique et guitare électrique ont un gain d'équilibre (0,4 / 0,4 / 0,7) mesuré hors ligne pour rester à ±1,5 dB du piano.
  - Basse : contrebasse, basse électrique, tuba. Toutes les formations sauf Classique et Guitare. Moteur : `_playBassAs` dans `playBandBeat`.
  - Le mode Arpèges joue toujours au piano.

- **Mes orchestres** (`band/band-presets.js`, sous-menu `<details id="band-presets">` replié par défaut, sous le mixeur du pop-up ; le nom de l'orchestre chargé reste visible à côté du titre). Un orchestre personnalisé garde **le son seulement** : formation, rythme imposé, instruments des pupitres, volumes, réverbération, swing et densité de la formation (ni tempo, ni mesure, ni tonalité). « ＋ Enregistrer » demande un nom (proposé : le nom actuel) ; le choisir dans la liste le recharge sans toucher à la grille, au tempo ni à la mesure, et le bouton affiche « Orchestre <nom> ». **Choisir un style de grille le remplace par l'orchestre du style**, comme un autre choix de formation, de rythme ou d'instrument (le nom disparaît du bouton). Gardés dans le navigateur (`localStorage`, clé `jamBandPresets`, 50 au plus, noms de 40 caractères) ; « Exporter » enregistre l'orchestre choisi seul dans un fichier à son nom (`Trio orgue.json`), ou, sans orchestre choisi, toute la liste dans `mes-orchestres.json` (`bandPresetsExport` ; `type: "chord-scales-orchestres"`) ; « Importer » lit les deux : à l'import, un orchestre identique est ignoré, un nom déjà pris avec un autre son devient « nom (2) ». Moteur : `saveBandPreset`, `loadBandPreset`, `deleteBandPreset`, `exportBandPresets`, `importBandPresets`, `_bandPresetName`.

Ce que **propose un style de grille** est dans sa **fiche** (`styles/style-registry.js`) : orchestre, rythme, tempo et signature, profil de gammes, tonalité imposée, longueur de la grille, réharmonisation de « Générer ». Les tables `STYLE_BAND`, `STYLE_GROOVE`, `STYLE_TEMPO_METER`, `STYLE_SCALE_PROFILE` (`styles/style-meta.js`), `styleProfile` et la longueur de `normalizeGeneratedGrid` (`grid/generation.js`) et la tonalité de `changeStyle` (`index.html`) en sont déduites. Les rythmes acceptés à l'import (`IMPORT_GROOVES`) et les orchestres relus dans un fichier sont ceux du catalogue.

**Ajouter un style de grille** (trois endroits ; `styles/style-registry.test.js` vérifie qu'ils restent d'accord) :
1. sa fiche dans `styles/style-registry.js`, au rang qu'il aura dans le menu ;
2. son générateur dans `styles/style-builders.js` (`STYLE_BUILDERS[clé]`) ;
3. une ligne `<option value="clé">` dans le menu `jam-style-select` d'`index.html`, au même rang.
Puis `npm test`, et `EMPREINTES_CAS=clé npm run empreintes:maj` pour enregistrer ses empreintes (seuls les nouveaux cas). Un style qui doit éviter certains accords à la génération (comme le rock, le brass band ou le jazz manouche) a en plus sa petite fonction de simplification dans `grid/generation.js`.

**Ajouter un orchestre** (formation) : son plan dans `band/` (fonction pure + test), une entrée dans `BAND_FORMATIONS`, `BAND_FORMATION_ORDER`, `BAND_FORMATION_LABELS`, `BAND_AUTO_LABELS`, `BAND_MENU` (`band/band-catalog.js`), son swing par défaut (`BAND_SWING_DEFAULTS`, `band/band-helpers.js` ; un test vérifie que chaque formation en a un), si besoin sa densité (`BAND_DENSITY_DEFAULTS`, `grid/grid-format.js`), une entrée factice `BAND_PATTERNS.clé` (`band-patterns.js`), ses extras de phrase (`band/phrase-plan.js`) et sa mémoire (`band/band-state.js`) ; dans `index.html` : le `<script>`, l'`<option>` de la liste Formation, l'aiguillage de `_buildBandPlanRaw`, le chargement des sons (`ensureBandAudio`), `_bandInstrumentsReady`, la lecture dans `playBandBeat` et les noms des curseurs (`updateBandInstrumentLabel`) ; enfin le fichier dans `SHELL_FILES` de `sw.js` (vérifié par `npm test`). Exemple complet : le Jazz manouche (section 5 quinquies).

**Ajouter un rythme à un orchestre** : l'ajouter à la liste `grooves` de sa formation, lui donner un nom de bouton dans `BAND_GROOVE_NAMES` et un libellé de liste dans `BAND_GROOVE_LABELS`, une entrée dans `BAND_MENU` (avec `tempo: true` s'il a un style de grille du même nom dont il doit prendre le tempo), puis l'ajouter à `IMPORT_GROOVES`. La liste « Rythme » se remplit toute seule. **Ajouter une formation** : en plus, une ligne `<option>` dans la liste « Formation » d'`index.html` (même place et même libellé que `BAND_FORMATION_ORDER` / `BAND_FORMATION_LABELS`, vérifié par le test).

**Avant et après toute modification de ce domaine** : `npm run test:empreintes` doit afficher `0 différent` (voir `TESTS.md`).

---

## 5. Tests

| Commande | Contrôle |
|---|---|
| `npm test` | Tous les tests unitaires (plus de 1 700) + cohérence du projet. Quelques secondes. |
| `npm run test:e2e` | L'appli entière dans un navigateur : chargement, Entraînement, portée, tous les styles de la Jam, lecture/arrêt, changement d'orchestre, plage sélectionnée ; et (`e2e/annotations.e2e.js`) les blocs des annotations : police, création de cadres (double-clic), mode édition (crayon) et blocs figés en lecture, zoom (aussi en édition), blocs indépendants qui se recouvrent, cadre visible / caché, repères et aimant, sélection multiple (rectangle, Maj / ⌘ / Ctrl, ⌘A), déplacement de groupe, copier-coller entre zones, migration des anciennes annotations, portée (cadre resserré, crayon, point, redimensionnement) ; le faux plein écran de la zone d'annotation et celui de la grille. |
| `npm run test:offline` | Le mode hors ligne pour de vrai : visite en ligne, puis réseau coupé ; la page se recharge, les 13 instruments se décodent, la portée et la police s'affichent, aucune requête ne part vers un autre site. |
| `npm run test:empreintes` | Empreintes sonores : chaque style, chaque entrée du menu Orchestre des changements d'instrument et les Arpèges (434 cas) doivent jouer **exactement** comme dans `e2e/empreintes/reference.json` (réglages, grille, et chaque note de chaque mesure). À lancer avant et après toute réorganisation des styles ou des orchestres. Environ 5 minutes ; détails dans `TESTS.md`. |

Installation du test navigateur (une fois) : `npm install` puis `npx playwright install chromium`. Sans cela, ses scénarios sont simplement ignorés.

Les tests n'écoutent pas le son et ne voient pas la vraie portée : la liste de contrôle manuelle de `TESTS.md` complète le tout.

Si un test échoue après votre modification, regardez la ligne `not ok` et le message d'erreur juste en dessous : ils indiquent le fichier et ce qui a changé.

---

## 5 bis. Le style Flamenco (orchestre Guitare)

Trois styles de grille du menu « Flamenco » (`flamencosolea`, `flamencobulerias`, `flamencotangos`, écrits dans `styles/style-builders.js`) proposent l'orchestre **Guitare** et imposent un rythme (`f-solea`, `f-bulerias`, `f-tangos`, voir `styles/style-meta.js`). Ce rythme fait passer la guitare de `band/guitar-plan.js` (arpèges classiques) à `band/flamenco-plan.js` :

- **Formes d'accords réelles** (La m 002210, Mi 022100, Sol 320003, Fa en barré…, cejilla quand la fondamentale n'est pas celle d'une forme ouverte), pas de renversements de piano ; les cordes à vide sonnent comme sur une guitare.
- **Compás de 12 temps** en 12/8 (soleá, bulerías) : la mesure commence sur le temps 12, accents sur 12-3-6-8-10 ; 4/4 pour la rumba / tangos. Gestes : coups de pouce, coups montants d'index, abanicos (rasgueos en éventail), pouce sur la basse, arpèges, **golpes** (la percussion `golpe` de `audio/drum-synths.js`, envoyée sur le bus de la guitare : elle suit son curseur de volume).
- **Percussions** (`flaPercussion` dans `band/flamenco-plan.js`, sons `cajonb`, `cajont`, `palma`, `sorda`, `pito` de `audio/drum-synths.js`) : cajón (grave au centre, claqué au bord), palmas claires et sourdes, pitos. Chaque palo a son cycle : soleá très discrète (palmas sourdes sur les accents, le cajón et les palmas claires arrivent avec l'intensité de la phrase), bulerías plus fournie (palmas claires sur les accents, sourdes en contretemps, pitos), rumba / tangos (grave – claqué – grave – claqué, palmas sur 2 et 4). Elles s'effacent pendant une falseta, font un petit roulement à la fin d'une phrase (remate) et s'arrêtent avec le golpe sur l'accord final. Elles passent par le bus de la batterie : en Flamenco, le curseur « Percus. » du pop-up Orchestre les règle (à 0, elles disparaissent) ; le golpe reste sur le curseur de la guitare. Leur tirage au hasard est à part (`flaHashRng`) : la guitare écrit exactement les mêmes mesures qu'avant.
- **Falsetas** (phrase à une voix qui retombe sur les accents, dans la gamme de l'accord : phrygien dominant sur le Mi), **remate** en fin de phrase, **adelanto** (le dernier coup montant annonce l'accord suivant), abanico et golpe sur l'accord final.
- Harmonie : cadence andalouse La m - Sol - Fa - Mi en triades, un ou deux accords par compás, tonalité par défaut La (voir `BRASS_KEYS` dans `changeStyle`). Aucune réharmonisation au bouton « Générer » (la couleur est dans le mode).
- Les autres signatures (2/4, 3/4, 6/8, 9/8) gardent un cycle générique sur les temps.


---

## 5 ter. Le style Salsa (orchestre Cuba)

Le style de grille « Salsa (4/4) » (`salsa`, écrit dans `styles/style-builders.js`) propose l'orchestre **Cuba** avec le rythme `salsa` (tempo 180, 4/4 ; voir `styles/style-meta.js`). Ce rythme fait passer l'orchestre de `band/cuban-plan.js` (afro-cubain) à `band/salsa-plan.js`. Tout est calé sur la **clave de son** (deux mesures : côté « trois » = temps 1, 2& et 4 ; côté « deux » = temps 2 et 3). Son sens, 3-2 ou 2-3, est fixé par la graine de la lecture et ne change pas en cours de morceau.

- **Piano** : montuno en octaves, une cellule par côté de la clave et par densité ; les coups de clave portent les voix hautes de l'arpège, les voix intérieures remplissent entre eux. Il passe au nouvel accord en même temps que la basse (anticipation).
- **Basse** : tumbao. Quinte sur le « et » du 2, puis fondamentale de l'accord suivant sur le temps 4 (ou le « et » du 4), tenue par-dessus la barre de mesure : le 1 n'est presque jamais joué.
- **Percussions** : clave en continu ; conga (claque sur le 2, tons ouverts sur le « et » du 2 et sur le 4) ; deux ambiances alternent par groupes de deux phrases : **son** (cáscara au flanc du timbal, bongos en martillo, güiro) puis **montuno** (cloche, maracas, piano plus dense) ; roulement de doubles croches au dernier temps d'une phrase.
- Nouveaux sons de `audio/drum-synths.js` : `shell` (cáscara), `guiro` et `guirot` (coup long et court), `bongoh` et `bongol` (bongó aigu et grave). Au niveau de performance minimal, güiro court et bongos sont supprimés.
- Harmonie : le plus souvent en mineur (i - iv - V7 - i, vamp i - V7, cadence andalouse, i - ♭VI - iiø - V7), plus rarement en majeur (I - IV - V7 - IV, I - vi - ii - V7) ; 16 mesures en quatre phrases de quatre.
- Choisir un autre orchestre ou une autre signature rythmique ramène l'orchestration habituelle : `salsa` n'est valable que pour l'orchestre Cuba en 4/4.
---

## 5 ter. Le style Cumbia (orchestre Cumbia)

Le style de grille **Cumbia colombienne (4/4)** du menu « Amérique Latine » (`cumbia`, écrit dans `styles/style-builders.js`) propose l'orchestre **Cumbia** (`band/cumbia-plan.js`, entrée factice `BAND_PATTERNS.cumbia` dans `band-patterns.js`). Même plomberie que les Balkans : l'accordéon prend la place du « piano » (curseur « Accordéon »), les percussions celle de la batterie (curseur « Percus. »).

- **Harmonie** : 16 mesures, A (8) puis B, le refrain (8), en triades et dominante V7, un accord par mesure ou par deux mesures. Référence en majeur (I - IV - V7, Sol par défaut, voir `BRASS_KEYS`) ; « Générer » propose parfois (40 %) une version mineure (i - iv - V7, ou i - ♭VII - ♭VI - V7). Chaque cellule de quatre mesures part de l'accord appelé par la précédente. Aucune réharmonisation.
- **Tempo** : 98 à la noire (la cumbia colombienne se danse entre 85 et 110) ; tout le plan est écrit en croches droites (swing 50 % par défaut, réglable comme les autres orchestres).
- **Percussions** (sons `guacd`, `guacu`, `llam`, `llamo`, `tamb`, `palo` de `audio/drum-synths.js`) : guacharaca (un coup descendant sur chaque temps, deux petits coups ascendants sur le « et » et le « a » : le « chu-chucu-chu »), llamador (étouffé sur 1 et 3, ouvert sur 2 et 4), tambora (coup grave sur 1 et 3, baguettes sur le bois aux contretemps), tambor alegre (réponses syncopées sur les congas, plus denses quand l'énergie monte), maracas en croches. Fin de phrase : roulement d'alegre.
- **Basse** (basse électrique aux doigts, comme le Pop) : fondamentale sur 1 et 3, quinte anticipée sur le « et » de 2 et 4 (tumbao), variantes avec tierce, octave et quinte grave ; une note d'approche annonce l'accord suivant en fin de phrase.
- **Accordéon** : mélodie en phrases de deux mesures, reprises à l'identique une phrase sur deux (carrure de quatre mesures) ; la question se pose sur la tierce ou la quinte, la réponse retombe sur la fondamentale ; doublure à la tierce inférieure une fois sur deux ; accords en contretemps (« ta-ka »), allégés sous la mélodie ; petite gamme rapide vers l'accord suivant en fin de phrase.
- Les autres signatures (2/4, 3/4 : cellules tronquées ; 6/8, 9/8, 12/8 : version simplifiée en tiers de temps) restent jouables.

---

## 5 quinquies. Pop-Rock enrichi et styles Rock (orchestre Pop-Rock)

L'orchestre **Pop-Rock** ne se limite plus à piano, basse et batterie. `band/rock-plan.js` (appelé par `band/pop-plan.js`) ajoute des **couches** et sept **rythmes rock** ; `audio/rock-synths.js` fournit les sons.

- **Couches du Pop-Rock ordinaire** (aucun rythme imposé, `popLayerExtras`, selon l'énergie de la phrase) : guitare électrique (arpèges clairs, accords grattés, contretemps étouffés, tronçonnage), orgue (nappe ou crescendo), cordes (nappe), tambourin. Les événements des instruments mélodiques sont rangés dans `plan.piano` avec un champ `inst` (`piano`, `gtr`, `organ`, `strings`) ; `plan.rock = true` les signale, `plan.tone` règle l'ampli, `plan.leslie` la vitesse du haut-parleur tournant. Le moteur les aiguille dans `playRockHit` (index.html) vers trois bus (curseurs « Guit. élec. », « Orgue », « Cordes » du pop-up Orchestre, visibles en Pop-Rock) ; le calcul des notes est `rockNotes` dans `audio/note-events.js`.
- **Sept styles de grille** (jukebox, groupe « Rock » ; formes dans `styles/style-builders.js`) qui imposent chacun un rythme : `rockroll` → `r-roll` (12 mesures, 160, swing 62 %), `rockclassic` → `r-classic` (118), `hardrock` → `r-hard` (132, mi mineur), `punk` → `r-punk` (145), `rockballad` → `r-ballad` (68), `bluesrock` → `r-blues` (12 mesures, 100, shuffle 67 %), `indierock` → `r-indie` (124). Les mêmes rythmes sont dans le menu Orchestre (« Rock : … », entrées `BAND_MENU` de `band/band-catalog.js`) ; choisir « Pop-Rock » efface le rythme. Le swing propre à un rythme est `GROOVE_SWING_DEFAULTS` (`band/band-helpers.js`) : le réglage manuel l'emporte.
- **Chaque rythme** (table `ROCK` de `rock-plan.js`) décrit en motifs de 16 doubles croches : charleston ou ride, grosse caisse, caisse claire (légèrement en retard sur le temps), notes fantômes, charleston ouvert, basse, guitare (accords de puissance, boogie, étouffé, arpèges, jangle), claviers, et l'**arc d'énergie** de quatre phrases (couplet, couplet, refrain, refrain) qui choisit les motifs « bas » ou « haut ». Roulements et breaks de fin de phrase : sept formules sur les toms rock.
- **Quatre rythmes ont un jeu « vivant »** (réglé dans la table `ROCK`) :
  - `r-roll` (années 50) n'a **pas de guitare électrique** (`guitar: null`) ; la **contrebasse mène** (`bassLead`) : lignes qui marchent (tierce, quinte, sixte, septième), accents sur les temps 2 et 4, course de quatre notes vers l'accord suivant en fin de phrase, notes avec `gainMul` 1,18 (le moteur le passe à `playBassAbs` → `bassNote`) et vrai son de contrebasse (`plan.upright`) même dans l'orchestre Pop-Rock ; batterie légèrement en retrait (`mix`). Le piano garde son boogie d'origine (main gauche qui marche, accords de main droite sur les contretemps).
  - `r-classic` (années 70), `r-hard` et `r-punk` : la guitare porte `vary` (`'classic'`, `'hard'`, `'punk'`) ; chaque phrase enchaîne plusieurs motifs (`gtrSeq`, `guitarLife`) que `varyGuitar` détend d'une mesure à l'autre (coups manqués, grattés sourds, paumes étouffées, relances en doubles croches, accords tenus, retombée sus4 → tierce, mesure d'arpège, arrêt sous les roulements), avec accents, retards (`lay`) et délais entre cordes irréguliers.
  - `r-hard` : peu de notes, longues (accords de puissance d'un temps à la mesure entière, riffs « 3 + 3 + 2 », quelques croches étouffées seulement pour lancer un accord, jamais de raccourcissement) ; un accord peut durer six temps (`hold`, mémoire `rockGtrHold` du moteur) sans ré-attaque au début de la mesure suivante.
  - `r-punk` (d'après « Antisocial » de Trust, 145) : batterie binaire droite (grosse caisse sur 1 et 3, caisse claire sur 2 et 4 pile sur le temps, charleston en croches, entrouvert sur les contretemps) ; guitare = chug de croches étouffées à la paume sur la fondamentale (symbole `m`) et, à chaque mesure, accord de puissance ouvert accentué sur le contretemps du premier temps (symbole `C`) ; le couplet joue le riff de base, le refrain claque davantage de contretemps ; la basse double les croches et glisse vers l'accord suivant au quatrième temps. Seul un roulement de batterie interrompt le chug (dès le troisième temps).
  - `r-blues` : en plus des dyades de boogie, des phrases de guitare solo (gamme pentatonique mineure et note bleue, `BLUES_LICKS`) sur les deux derniers temps de certaines mesures.
- **Kit rock** (`audio/drum-synths.js`) : `rkick`, `rsnare`, `rghost`, `rtom1` à `rtom4`, `tmb` et `tmbs` (tambourin), `clap`. Les toms sont des membranes à plusieurs modes avec attaque, résonance et petite chute de hauteur (plus de sinus pur de boîte à rythmes) ; l'ancien kit (`kick`, `snare`, `tom1` à `tom3`) reste utilisé par les autres orchestres.
- **Sons** : tout est synthétisé ou réutilise des échantillons déjà dans l'application (aucune nouvelle banque). La guitare joue l'échantillon `electric_guitar_clean` dans un ampli simulé (propre, crunch, saturé, lourd, surf : préampli, saturation à lampes, haut-parleur, écho). L'orgue est additif (neuf tirettes, claquement de touche, percussion, Leslie lent ou rapide), les cordes sont une « string machine » (scies désaccordées, chœur d'ensemble). Aux niveaux de performance allégés, ces synthés simplifient leur chaîne.
- Si le volume d'un instrument rock paraît déséquilibré, régler d'abord `AMP_TONES[...].level` (guitare), puis les valeurs par défaut de `bandVolumes` dans `index.html`.

---

## 5 quater. Les styles Balkans (orchestre Balkans)

L'orchestre **Balkans** (`band/balkan-plan.js`, entrée factice `BAND_PATTERNS.balkan`) joue accordéon, basse et percussions (tapan, daire, darbuka). Huit styles de grille du menu « Balkans » l'utilisent ; trois « couleurs » de jeu se partagent le même fichier, choisies par le rythme imposé du style de grille (`STYLE_GROOVE` dans `styles/style-meta.js`, lu par `getEffectiveGroove('balkan')`) :

| Style de grille | Rythme imposé | Couleur | Signature, tempo, tonalité |
|---|---|---|---|
| `balkan` : kolo / čoček | aucun | danse | 2/4, 128, ré mineur |
| `balkan98` : aksak | aucun | danse | 9/8 (2+2+2+3), 100, la mineur |
| `balkansevdah` : ballade lente | `bk-sevdah` | sevdah | 4/4, 60, la mineur |
| `balkantsifte` : tsifteteli / čoček | `bk-tsifte` | tsifte | 4/4, 100, ré mineur |
| `balkan58` : paidouchko | aucun | danse | 5/8 (2+3), 140, la mineur |
| `balkan78` : lesnoto | aucun | danse | 7/8 (3+2+2), 120, ré mineur |
| `balkan78r` : ratchenitsa | aucun | danse | 7/8 (2+2+3), 150, sol majeur |
| `balkan118` : kopanitsa | aucun | danse | 11/8 (2+2+3+2+2), 150, mi mineur |

- **La ligne chantée de l'accordéon** (art `lin`) n'est plus tirée mesure par mesure : une phrase de 4 mesures est écrite **A B A C** (question, réponse, question, conclusion). Chaque rôle a son rythme (cellules par groupe de croches, ou mesures écrites à la main pour la ballade et le tsifteteli : `BK_BAR8`) et son contour (`balkanContour`), identiques à chaque retour du rôle, donc reconnaissables même quand l'accord change. La ligne est liée (jeu au soufflet), surtout conjointe, pose les notes longues des temps forts sur des notes de l'accord, prépare le changement d'accord par un degré conjoint, évite de répéter la note précédente et se pose en fin de phrase (fondamentale, ou quinte / tierce sur une dominante). `mel = 0` : la phrase commence par l'accompagnement seul (entrée).
- **Ornements** (art `orn`, supprimés au niveau de performance « Minimal » et quand le tempo dépasse 5 croches/s) : petite note sur le temps (kvaka), mordant, mélisme avant une note longue.
- **Fin de phrase** : la petite phrase rapide vers l'accord suivant part de la dernière note de la ligne.
- **Sevdah** : notes longues et ornées, main gauche en nappe tenue ou en arpège doux (arts `pad` / `arp`), basse en notes longues, percussions presque absentes (aucune pendant la 1re phrase).
- **Tsifteteli** : darbuka « maqsum » (dum tek . tek dum . tek .), basse calée sur les dum, contretemps de l'accordéon sur les tek, ligne syncopée et ornée.
- Les autres signatures restent jouables avec toutes les couleurs (accompagnement de danse, ligne et ornements propres à la couleur).

### Mesures aksak (5/8, 7/8, 11/8)

Signatures du menu « Mesure » (groupe « Aksak ») : `5/8` (2+3), `7/8` (3+2+2), `7/8b` (2+2+3), `11/8` (2+2+3+2+2), décrites par `AKSAK_METERS` (`grid/grid-format.js`).
- **Un temps par groupe de croches** : le moteur compte `groups.length` temps par mesure, de durées inégales (`_beatUnitsAt`) ; le métronome, l'intro et le compteur suivent ces temps, le clic de croche compte 2 ou 3 croches selon le temps. Le **BPM compte le temps court** (2 croches = une noire) : un temps de 3 croches dure une noire et demie.
- **Orchestre Balkans** : écrit directement en temps inégaux (`env.groups`), le plan est en noires (`units: true`) : tapan (mailloche sur le 1er temps et les temps longs, baguette ailleurs) ou darbuka, basse sur chaque temps, contretemps de l'accordéon en fin de temps, ligne chantée par cellules de 2 ou 3 croches, phrase rapide et roulement dans le dernier temps.
- **Autres orchestres** (et bouton « Arpèges ») : ils jouent une mesure régulière prêtée (`proxy` : 2/4 en 5/8, 3/4 en 7/8 et 11/8 vu comme 4+3+4 croches), étirée sur les vraies durées par `stretchPlanToGroups` (`band/band-helpers.js`). Pas de swing en aksak.
- Mesure à deux accords : la coupure tombe au début du temps `split` (5/8 : 2|3, 7/8 : 3|2+2, 7/8b : 2+2|3, 11/8 : 2+2|3+2+2) ; les deux moitiés de la case gardent la même largeur.

## 5 quinquies. Le jazz manouche (orchestre Jazz manouche)

Deux styles de grille : **Jazz manouche (swing gitan)** dans le groupe « Jazz » (`manouche`, 4/4, 180, la mineur) et **Valse manouche** dans « Valses » (`valsemanouche`, 3/4, 160, ré mineur), écrits dans `styles/style-builders.js` (`manoucheKit`, `manoucheForm`, `valseManoucheForm`). Ils proposent l'orchestre **Jazz manouche** (`band/manouche-plan.js`, entrée factice `BAND_PATTERNS.manouche`), qui se choisit aussi dans la liste « Formation » pour n'importe quelle grille (sans rythme à choisir : liste « Rythme » grisée).

- **Harmonie** : vocabulaire de Django Reinhardt. Mineur : i6 (accord `x:m:P:6:-`, mineur mélodique), iv6, V7 sur le phrygien dominant, ♭VI7 → V7, V7 de V (II7), I7 → iv, iiø. Majeur : I6 ou 6/9, diminué de passage (I6 - ♯I°7 - ii7), chaînes I6 - VI7 - II7 - V7. Formes de 32 mesures : grille de 16 mesures (esprit « Minor Swing », « Les Yeux noirs ») jouée deux fois, AABA mineur (pont I7 - iv6 ou au relatif majeur, avec marqueur de modulation `kc`), AABA majeur. La valse : A mineur (16) puis B au relatif majeur qui revient au mineur. « Générer » : diminués de passage, dominantes secondaires, quelques ii-V et approches chromatiques ; `simplifyManouche` (`grid/generation.js`) ramène les septièmes majeures à des sixtes et les accords altérés à des 7(♭9).
- **Pompe** (guitare rythmique, curseur « Pompe » = bus du piano) : 4/4 « boum » bref sur 1 et 3 (basse + deux notes), « tchac » accentué et aussitôt étouffé sur 2 et 4, suivi d'un coup remonté presque muet ; 3/4 boum - tchac - tchac ; 2/4 boum - tchac ; mesure composée : une pulsation par noire pointée ; sous 100 à la noire : quatre coups égaux et doux (ballade). Formes de guitare à 4 sons (`manoucheVoicing`) : basse sur la 6e ou la 5e corde, trois notes au-dessus (m6 = 1-♭3-5-6, 7 = 1-3-5-♭7, 7(♭9) avec la ♭9, °7 entier), conduite des voix d'une mesure à l'autre. En fin de bloc, le dernier « tchac » glisse parfois d'un demi-ton au-dessus de l'accord suivant.
- **Contrebasse** (curseur « Contreb. ») : deux temps (fondamentale, quinte) avec une note de liaison vers l'accord suivant, en noires dans les phrases plus chargées ; valse : le 1 ; ballade : blanches.
- **Guitare solo** (curseur « Guit. solo », bus de la guitare du quinteto) : courte phrase en fin de phrase (`manoucheLick` : arpège diminué en triolets sur une dominante, arpège de l'accord avec broderie chromatique, ou descente chromatique) qui retombe, au début de la mesure suivante, sur la tierce (ou la 6e / 7e) de l'accord suivant.
- **Violon** (curseur « Violon », même échantillon VPO et même bus que le quinteto) : nappes tenues sur une note guide (tierce, 6e / 7e) conduite au plus près, rejouées toutes les deux mesures sur un accord tenu, ou petites réponses en croches une mesure sur deux.
- **Densité** (curseur, 50 % par défaut) : à 0, pompe et contrebasse seules ; au-dessus de 50 %, la guitare répond aussi au milieu des phrases et le violon est presque toujours là. **Swing** : 60 % par défaut. Pas de batterie (curseur grisé).
- **Son** : l'appli n'a pas d'échantillon de guitare à cordes métal ; les deux guitares utilisent la guitare nylon (MusyngKite) passée dans un égaliseur « Selmer » (`_getMnBuses` : graves allégés, médium vers 1,2 kHz, présence vers 3,2-3,5 kHz, compression courte). Niveau Minimal : pompe seule (ni guitare solo, ni violon, ni coups remontés).

## 5 sexies. Les styles mexicains (orchestre Mexique, sans cuivres)

Six styles de grille du groupe « Mexique » du jukebox (formes dans `styles/style-builders.js` : `sonJarochoForm`, `huapangoForm`, `polkaNortenaForm`, `boleroTrioForm`, `rancheraForm`, `mariachiForm`) proposent l'orchestre **Mexique** (`band/mexico-plan.js`, entrée factice `BAND_PATTERNS.mexico`), qui se choisit aussi dans la liste « Formation » pour n'importe quelle grille. Aucun cuivre : ni les trompettes du mariachi, ni la banda.

| Style de grille | Rythme | Formation | Signature, tempo, tonalité |
|---|---|---|---|
| `sonjarocho` : son jarocho | `mx-jarocho` | jaranas, requinto jarocho, leona, zapateado (tarima) | 6/8, 126, ré |
| `huapango` : huapango norteño | `mx-huapango` | accordéon, bajo sexto, basse électrique, batterie | 6/8, 104, sol |
| `polkanortena` : polka norteña / corrido | `mx-polka` | accordéon, bajo sexto, basse électrique, batterie | 2/4, 132, do (32 mesures, trío à la sous-dominante) |
| `bolerotrio` : bolero romántico | `mx-bolero` | requinto, deux guitares, guitarrón, maracas, bongó | 4/4, 80 (32 mesures AABA) |
| `ranchera` : canción ranchera | `mx-ranchera` | guitarrón, vihuela, guitare, requinto | 3/4, 168, sol (32 mesures) |
| `mariachi` : son jalisciense | `mx-mariachi` | guitare qui chante (sixtes, tierces) à la place des cuivres, vihuela, guitare, guitarrón | 6/8, 112, ré |

- **Le rythme suit la mesure** (`mexicoGroove`) : chaque rythme garde sa formation. Norteño : six croches (6/8, 3/4, 9/8, 12/8) → huapango, 2/4 ou 4/4 → polka. Son jarocho : six croches → son, 4/4 → bolero, 2/4 → ranchera. Bolero en six croches → ranchera (vals). La ranchera joue partout : vals (3/4, 6/8), polka ranchera (2/4), bolero ranchero (4/4). « Auto » : mesure composée → son jarocho, 4/4 → bolero, 3/4 et 2/4 → ranchera.
- **Écriture en cases** : une croche en six croches (cycle de 6, coupé 3 + 3 ou 2 + 2 + 2 : la **sesquiáltera**), une double croche en polka (cycle d'une mesure de 2/4), une croche en bolero et ranchera binaire (cycle d'une mesure de 4/4).
- **Son jarocho** : rasgueo de la jarana (figures `MX_JARANA` : 6/8, 3/4, apagones étouffés), enchaînées par `MX_JARANA_SEQ` ; seconde jarana sur les coups accentués quand la phrase s'anime ; leona à contretemps ; zapateado talon (`cajonb`) et pointe (`cajont`), discret à l'entrée, redoble en fin de phrase.
- **Norteño** : accordéon qui chante en tierces (art `lin`, adornos en `run`, ornements `orn`, nappe `pad` quand il se tait) ; bajo sexto (basse sur les appuis et accords en rasgueo dans le huapango, « tchac » sur les contretemps de la polka) et ses **bajeos** (notes conjointes vers la basse de l'accord suivant, `mxWalk`) ; basse électrique tónica - quinta ; batterie légère (polka : grosse caisse sur les temps, caisse claire sur les contretemps).
- **Bolero** : guitares en pouce + accords (`clasico`), arpèges ou rasgueo (`MX_BOLERO_GTR`) ; requinto en tierces avec ses triolets au tour de phrase ; guitarrón discret ; maracas en croches et bongó très doux après l'introduction.
- **Ranchera** : guitarrón sur le 1 (fondamentale, puis quinte à la mesure suivante du même accord), bajeos vers l'accord suivant ; vihuela sèche et aiguë et guitare sur les temps faibles (`MX_RANCHERA`) ; requinto pour les adornos ; pas de percussions (curseur grisé).
- **Mariachi** (sans trompettes ni violons) : une mesure en 6/8, la suivante en 3/4 (guitarrón `MX_MARIACHI`), vihuela en rasgueo avec apagones, guitare sur les appuis, bajeos du guitarrón ; la guitare chante en sixtes, en ligne continue (`flow` : rythmes sans trou `MX_FLOW_T`, notes qui sonnent jusqu'à la suivante, contour sur deux mesures, adorno enchaîné à la ligne, notes liées par-dessus la barre) ; vihuela à figure constante sur la phrase (`MX_VIHUELA`, apagón seulement sur la dernière croche), guitare tenue d'un appui à l'autre ; pas de percussions.
- **Voix chantée** (requinto, accordéon, guitare du mariachi) : rôles par quart de phrase (`MX_ROLES` : mélodie, silence, adorno), rythmes par famille (`MX_RHYTHMS`), ligne posée sur les notes de l'accord aux appuis et ramenée vers le milieu de son registre (`mxLine`). Profil de chaque rythme dans `MX_LEAD_STYLE` : registre, doublure (toujours une note de l'accord : tierce, ou sixte au mariachi), sauts d'arpège, articulation (détaché), liant (la dernière note passe la barre si elle appartient à l'accord suivant : `st.tie`), adornos qui commencent en cours de mesure et passent la barre (`makeAdorno`, `st.spill`), registre changeant, accordéon « sec » (`e.dry` : deux anches presque accordées, voir `accordionNotes`). Le curseur **Densité** (50 % = l'écriture d'origine) la fait se taire plus souvent ou chanter davantage (`mxDensify`).
- Moteur : `buildMexicoPlan` (mémoire `_mxState`), `playMexicoHit` aiguille `e.inst` : `acc` → accordéon, `gtr` → guitare nylon (bus réglé clair, comme le violão du choro). Curseurs : « Accordéon » ou « Guitares », « Basse », « Leona » ou « Guitarrón », « Batterie » ou « Percus. ».

## 6. Mode hors ligne (service worker)

**Principe.** À la première visite en ligne, `sw.js` garde dans le navigateur la page, le code, la police, les bibliothèques et les icônes (« cache appli », téléchargé d'un coup). Quatre secondes après le chargement, il télécharge aussi en arrière-plan les 21 fichiers de sons (« cache sons », ~35 Mo) ; une pastille en bas à gauche indique `Sons hors ligne : x/21`, puis `✓ Prêt hors ligne`. Ensuite l'appli s'ouvre et joue sans réseau. Les grilles sauvegardées restent dans l'appareil (`localStorage`).

**Mises à jour.** En ligne, `sw.js` va toujours chercher la dernière version des fichiers de l'appli (réseau d'abord, 3 secondes maximum) et met la copie à jour ; hors ligne ou réseau trop lent, il sert la copie gardée. Il n'y a **pas de numéro de version à changer** : un `git push` suffit, la nouvelle version apparaît à l'ouverture suivante avec du réseau. Les sons, eux, ne changent jamais : ils restent en cache.

**Quand modifier `sw.js`.**
- Ajout ou suppression d'un fichier chargé par `index.html` (module `.js`, feuille de style, police, icône) → ajouter ou retirer la ligne dans `SHELL_FILES`. Le test `tools/sw-check.test.js` échoue tant que la liste n'est pas à jour.
- Ajout d'un instrument → ajouter `[banque, nom]` dans `LOCAL_SOUNDFONT_INSTRUMENTS` (`audio/local-soundfonts.js`) et copier son fichier `<nom>-mp3.js` dans `sounds/<banque>/`. Les fichiers viennent de https://github.com/gleitz/midi-js-soundfonts (branche `gh-pages`). Le test `audio/local-soundfonts.test.js` vérifie que tout instrument demandé par `index.html` est dans la liste et que son fichier existe.
- Cuivres du Brass band et cordes frottées de l'orchestre Piazzolla (Virtual Playing Orchestra) → les huit fichiers de `sounds/VPO/` sont déjà dans la liste des sons à garder (`VPO_ALL_FILES`, `audio/vpo-brass.js`). Si un de ces fichiers manque, l'appli retombe toute seule sur les anciens sons MusyngKite (qui restent dans `sounds/MusyngKite/` pour cela).
- Forcer tous les appareils à repartir de zéro (rare) → changer `SHELL_CACHE` / `SOUNDS_CACHE` (`-v1` → `-v2`) dans `sw.js`.

**À savoir.**
- Le service worker ne marche pas quand on ouvre `index.html` par double-clic (`file://`) : l'appli fonctionne alors avec ses fichiers locaux, sans mise en cache. Dans ce cas les navigateurs interdisent à Soundfont-player de lire les fichiers de sons par `XMLHttpRequest` ; `audio/local-soundfonts.js` les charge donc comme des `<script>` (testé par `npm run test:offline`). Pour essayer aussi le mode hors ligne en local : `npx serve` ou `python3 -m http.server` depuis la racine, puis `http://localhost:8000`.
- Tous les chemins sont relatifs : l'appli marche à la racine d'un site comme dans un sous-dossier (`https://…github.io/Chord-Scales/`).
- Pour mettre à jour VexFlow ou Soundfont-player : remplacer le fichier dans `vendor/` (et son numéro de version dans ce README). Ne pas recharger depuis un CDN.
- Les iPhone et iPad peuvent vider la mémoire d'un site non ouvert depuis plusieurs semaines : rouvrir l'appli une fois avec du réseau suffit à tout retélécharger.

---

## 7. Où en est le code

- `index.html` est passé d'environ 16 000 à environ 6 100 lignes ; la logique pure est dans 39 modules testés.
- Il reste dans `index.html` des méthodes surtout liées à l'écran et au son : câblage des événements, Web Audio (réverbération, bus des cuivres et du tango), création des éléments.
- Pistes possibles, par ordre d'intérêt :
  1. Découper `JamEngine` (une seule classe de plus de 4 000 lignes) en plusieurs fichiers par responsabilité (lecture, édition de grille, orchestre, rendu), sans changer la logique.
  2. Ne retoucher le reste (Web Audio, câblage DOM) que lorsqu'une fonctionnalité l'exige : le gain de les extraire est faible.

---

## 8. Travailler avec Claude sur ce projet

Pour une modification, donnez-lui :
- ce que vous voulez changer, **et** le comportement à conserver (« ne rien changer d'autre ») ;
- le message d'erreur ou les lignes `not ok` si un test échoue ;
- les fichiers concernés (`index.html` et le module touché, avec son dossier `app/…`), ou le projet entier : zip de la racine, `zip -r projet.zip . -x "*/node_modules/*" "node_modules/*" ".git/*" "*.DS_Store" "*.zip"`.

Demandez-lui aussi de lancer `npm test` (et `npm run test:e2e`) avant de vous renvoyer des fichiers, et de vous dire ce qu'il faut tester à l'oreille.

---

## Crédits des sons

Les cuivres de l'orchestre Brass band (trompette, cor, trombone, tuba), ainsi que le violon (tenu et spiccato) et la contrebasse à l'archet de l'orchestre Piazzolla, utilisent des échantillons de la bibliothèque libre **Virtual Playing Orchestra** de Paul Battersby (https://virtualplaying.com), elle-même assemblée à partir d'enregistrements de l'Université d'Iowa (Electronic Music Studios) et de Sonatina Symphonic Orchestra (Mattias Westlund) pour les cuivres, de **No Budget Orchestra** (CC BY-SA 4.0) pour le violon et de **VSCO 2 Community Edition** (CC0) pour la contrebasse. Détails et licences : `licenses/VPO-LICENSE.txt`.

## Retours de partie et repères A / A′

- **Génération** : une partie qui revient (A … B … A) reprend le début de la première, au moins deux mesures ; sa fin peut changer. `headOf` (`styles/style-builders.js`) écrit ces A′, et `tagReturnSlots` / `copyTwinSlots` (`grid/generation.js`) reportent la réharmonisation de « Générer » sur chaque retour.
- **Repères** (`assignAutoParts`, `grid/edit-ops.js`) : « A » quand les accords reviennent (éventuellement raccourcis), A′, A″… quand ils changent ; chaque version garde son repère. Les grilles enregistrées ne sont pas relettrées.
