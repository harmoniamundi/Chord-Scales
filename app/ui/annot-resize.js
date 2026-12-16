// ui/annot-resize.js — partage de la hauteur entre la grille d'accords et le panneau du bas, sans DOM.
// Onglet Annotations, écran large, jam lancée ou non : la grille d'accords et les annotations se partagent toute la hauteur de la fenêtre :
//  - par défaut, la grille garde sa taille et les annotations prennent toute la place restante jusqu'au bas de la fenêtre ;
//  - la poignée posée en haut des annotations les tire vers le haut : la grille rétrécit d'autant (elle défile, et suit la lecture pendant la jam),
//    sans descendre sous une ligne de dominos. Ce « tirage » (pull, en px) est gardé dans localStorage (« jamAnnotPull »).
// Onglets de gammes (Gammes, Intervalles, Notes, Lettres), jam arrêtée : même poignée (arzScalesLayout), dans les deux sens. Sans tirage, la mise en
//    page d'origine est gardée ; le réglage, commun à ces onglets, est séparé de celui des annotations (« jamScalesPull »).
// Le moteur (index.html) mesure la place (total, hauteur du contenu de la grille), appelle arzLayout et pose le résultat sur les
// variables CSS « --jam-row1-h » et « --jam-annot-play-h » de #view-jam (voir style.css).
// Chargé par index.html via <script src="app/ui/annot-resize.js"> et testé par ui/annot-resize.test.js.

const ARZ_MIN = 120;          // hauteur minimale des zones d'annotation (px)
const ARZ_GRID_MIN = 84;      // hauteur minimale de la grille d'accords quand on tire les annotations vers le haut (une ligne de dominos)
const ARZ_STEP = 10;          // pas des flèches du clavier (× 5 avec Maj)
const ARZ_STORAGE_KEY = 'jamAnnotPull';
const ARZ_SCALES_KEY = 'jamScalesPull';

// Tirage mémorisé : entier positif ou nul (0 = annotations sous la grille, à sa taille normale).
function arzParsePull(stored) {
    const n = Math.round(Number(stored));
    return Number.isFinite(n) && n > 0 && n <= 5000 ? n : 0;
}

// Même lecture pour les onglets de gammes, où le tirage peut être négatif (grille agrandie).
function arzParseSignedPull(stored) {
    const n = Math.round(Number(stored));
    return Number.isFinite(n) && Math.abs(n) <= 5000 ? n || 0 : 0;
}

// Partage de la hauteur. total = hauteur de la grille + hauteur des zones d'annotation + place libre sous la carte ;
// gridContent = hauteur du contenu de la grille (toutes ses lignes) ; pull = tirage voulu.
// Renvoie { grid, annot, pull, maxPull } : hauteur de la grille, des zones, tirage retenu (borné) et tirage maximal.
function arzLayout({ total, gridContent, pull }) {
    const T = Math.max(0, Math.round(Number(total) || 0));
    const G = Math.max(0, Math.round(Number(gridContent) || 0));
    const gridNat = Math.max(0, Math.min(G, T - ARZ_MIN));        // la grille entière, si les annotations gardent au moins ARZ_MIN
    const gridMin = Math.min(gridNat, ARZ_GRID_MIN);
    const maxPull = Math.max(0, gridNat - gridMin);
    const p = Math.max(0, Math.min(maxPull, Math.round(Number(pull) || 0)));
    const grid = gridNat - p;
    return { grid, annot: Math.max(ARZ_MIN, T - grid), pull: p, maxPull };
}

// Onglets de gammes. gridNow = hauteur actuelle de la grille sans tirage ; gridContent = hauteur de tout son contenu (plus grande si elle défile) ;
// total = gridNow + hauteur visible des gammes. pull > 0 : gammes agrandies ; pull < 0 : grille agrandie, au plus jusqu'à son contenu entier,
// les gammes gardant au moins ARZ_MIN. Renvoie { grid, annot, pull, minPull, maxPull }.
function arzScalesLayout({ total, gridNow, gridContent, pull }) {
    const T = Math.max(0, Math.round(Number(total) || 0));
    const G = Math.max(0, Math.round(Number(gridNow) || 0));
    const gridMax = Math.max(G, Math.min(Math.round(Number(gridContent) || 0), T - ARZ_MIN));
    const maxPull = Math.max(0, G - ARZ_GRID_MIN);
    const minPull = Math.min(0, G - gridMax);
    const p = Math.max(minPull, Math.min(maxPull, Math.round(Number(pull) || 0)));
    return { grid: G - p, annot: Math.max(0, T - G + p), pull: p, minPull, maxPull };
}

// Tirage pendant un glisser : la poignée est en haut des annotations, monter (y plus petit) les agrandit.
function arzDragPull(startPull, startY, y) {
    return Math.round(Number(startPull) + (Number(startY) - Number(y)));
}

// Touche du clavier sur la poignée : nouveau tirage (non borné : arzLayout le borne), ou null si la touche ne le concerne pas.
// ↑ agrandit les annotations, ↓ les réduit, Maj = pas de 50 ; Début = tout en haut (maximum), Fin = position normale.
function arzKeyPull(pull, key, shift, maxPull, minPull = 0) {
    const step = ARZ_STEP * (shift ? 5 : 1);
    if (key === 'ArrowUp') return pull + step;
    if (key === 'ArrowDown') return Math.max(minPull, pull - step);
    if (key === 'Home') return Math.max(0, Math.round(Number(maxPull) || 0));
    if (key === 'End') return 0;
    return null;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ARZ_MIN, ARZ_GRID_MIN, ARZ_STEP, ARZ_STORAGE_KEY, ARZ_SCALES_KEY, arzParsePull, arzParseSignedPull, arzLayout, arzScalesLayout, arzDragPull, arzKeyPull };
}
