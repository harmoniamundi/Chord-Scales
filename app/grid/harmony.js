// grid/harmony.js — lecture harmonique d'une grille, sans DOM : symboles d'accords (notation Jam), tonalité en vigueur à une mesure,
// étiquettes de fonction (I, V/ii, subV…) et lectures alternatives proposées par l'éditeur de fonction tonale.
// Les réglages du moteur passent par des paramètres : mainKey (tonique de la grille) et rootLabels (noms des 12 fondamentales,
// selon l'enharmonie choisie). Chargé par index.html via <script src="grid/harmony.js"> (après grid/generation.js, dont il
// utilise romanDeg et chordFamily) et testé par grid/harmony.test.js.

// Sous Node, la théorie se charge ; en navigateur ce sont des globaux (theory.js).
const HARM_THEORY = (typeof lookupChord !== 'undefined')
    ? { lookupChord, chordInfo, chordTypes, chordRootName, contextChordRootName, keyScaleRootName, bassNoteName }
    : require('../theory.js');
const HARMONY_BUILD = '2026-12-17-d'; // numéro de version affiché par la page (détecte un fichier oublié lors d'une mise en ligne)
if (typeof romanDeg === 'undefined' && typeof require === 'function') {
    var { romanDeg, chordFamily, convertRomanText, convertRomanLabel } = require('./generation.js');
}
// FN_MINOR_MODES est une constante globale (grid/generation.js) : on la reprend sous un nom propre à ce fichier.
const HARM_MINOR_MODES = (typeof FN_MINOR_MODES !== 'undefined') ? FN_MINOR_MODES : require('./generation.js').FN_MINOR_MODES;
const HARM_MODE_SCALES = (typeof FN_MODE_SCALES !== 'undefined') ? FN_MODE_SCALES : require('./generation.js').FN_MODE_SCALES;

// Notation Jam d'un accord : une triade majeure s'écrit avec la fondamentale seule (D, C, F#…).
function jazzChordNotation(chordId) {
    // En mode Jam, une triade majeure s'écrit avec la fondamentale seule (D, C, F#...)
    if (chordId === 'majTriad') return '';
    const built = HARM_THEORY.lookupChord(chordId);
    if (built && built.built) return built.jazz;   // accord composé : symbole généré
    const notation = {
        maj7: 'Δ',
        maj9: 'Δ9',
        '6': '6',
        maj7sharp11: 'Δ#11',
        maj7sharp5: 'Δ#5',
        m7: '−7',
        m9: '−9',
        m11: '−11',
        mmaj7: '−Δ7',
        '7': '7',
        '9': '9',
        '7alt': '7alt',
        '7b9': '7♭9',
        '7sharp5': '7#5',
        m7b5: 'ø',
        dim7: '°',
        '7sus4': '7sus4'
    };
    return notation[chordId] || (HARM_THEORY.lookupChord(chordId) || HARM_THEORY.chordTypes.maj[0]).name;
}

// rootName (facultatif) : fondamentale écrite en contexte (voir gridRootNames) ; sinon l'orthographe habituelle.
function chordSymbol(chord, rootLabels, rootName = null) {
    const root = rootName || HARM_THEORY.chordRootName(chord.rootIndex, chord.chordId, rootLabels);
    const symbol = `${root}${jazzChordNotation(chord.chordId)}`;
    if (Number.isInteger(chord.bassRootIndex) && chord.bassRootIndex !== chord.rootIndex) return `${symbol}/${HARM_THEORY.bassNoteName(chord.rootIndex, chord.chordId, chord.bassRootIndex, rootLabels, root)}`;
    return symbol;
}

// Fondamentale écrite d'un accord de la grille (bloc i, moitié half : 0 = 1er accord, 1 = 2d accord d'une mesure à deux
// accords), d'après l'accord qui le suit dans l'ordre de la grille (voir contextChordRootName : B#°7 avant C#m7, E#°7 avant
// B/F#…). Le dernier accord est suivi du premier (lecture en boucle). Renvoie null si le bloc n'existe pas.
// key (facultatif) : { index, quality } de la tonalité principale : un accord sur un degré de la gamme s'écrit sur la lettre de ce degré
// (Cb∆ et non B∆ en Sol♭ majeur), sauf quand l'accord suivant impose déjà une écriture (diminué de passage).
function gridRootName(grid, i, half, rootLabels, key = null) {
    const st = grid[i];
    if (!st) return null;
    const isSplit2 = !!(st.split && st.measures === 1);
    const chord = (half === 1 && isSplit2) ? st.split : st;
    const next = (chord === st && isSplit2) ? st.split : (grid.length > 1 ? grid[(i + 1) % grid.length] : null);
    const ctx = HARM_THEORY.contextChordRootName(chord.rootIndex, chord.chordId, rootLabels, next);
    if (!key || ctx !== HARM_THEORY.chordRootName(chord.rootIndex, chord.chordId, rootLabels)) return ctx;
    return HARM_THEORY.keyScaleRootName(chord.rootIndex, chord.chordId, rootLabels, key.index, key.quality) || ctx;
}
// Toute la grille : tableau parallèle à grid, [1er accord, 2d accord ou null].
function gridRootNames(grid, rootLabels, key = null) {
    return grid.map((st, i) => [gridRootName(grid, i, 0, rootLabels, key), (st.split && st.measures === 1) ? gridRootName(grid, i, 1, rootLabels, key) : null]);
}

// Les caractères absents de la police Kalam (Δ, ♭, ♯ et le signe moins « − » du mineur) sont isolés dans un <span>
// afin que le téléphone puisse leur imposer une police qui les contient (sinon il les tire d'une police « cursive »
// de secours : tiret trop fin, Δ qui ressemble à un D…). Le texte reçu doit déjà être du HTML valide.
function glyphHtml(text) {
    return String(text).replace(/[Δ♭♯−]/g, (c) => `<span class="jam-glyph">${c}</span>`);
}

// Version HTML du symbole pour la grille (voir glyphHtml).
function chordSymbolHtml(chord, rootLabels, rootName = null) {
    return glyphHtml(chordSymbol(chord, rootLabels, rootName));
}

// Tonalité en vigueur à une mesure (et une moitié de mesure) : celle du dernier marqueur de modulation
// (modKey, posé quand l'utilisateur choisit une lecture « I de X », « IV de X », etc.) rencontré en
// remontant la grille, sinon la tonalité de la grille. excludeSelf : ignore le marqueur du bloc lui-même
// (tonalité qui précède cet accord, base des lectures proposées).
function localKeyInfo(flatMeasures, index, half = 0, excludeSelf = false, mainKey = 0) {
    const fallback = { root: mainKey, minor: false, marked: false };
    if (!Array.isArray(flatMeasures) || !flatMeasures.length || !(index >= 0)) return fallback;
    const i0 = Math.min(index, flatMeasures.length - 1);
    const selfStep = flatMeasures[i0].stepIndex;
    for (let j = i0; j >= 0; j--) {
        const m = flatMeasures[j];
        const own = excludeSelf && m.stepIndex === selfStep;
        // marqueur de la 2e moitié de mesure : en vigueur seulement pour elle-même (2e moitié) ou pour les mesures suivantes
        if (m.split && m.split.modKey && (j < i0 || half === 1) && !own) return { root: m.split.modKey.root, minor: !!m.split.modKey.minor, marked: true };
        // marqueur du bloc : sauf le sien propre, sauf pour la 2e moitié de la mesure qu'il marque
        if (m.modKey && (!own || (half === 1 && j === i0))) return { root: m.modKey.root, minor: !!m.modKey.minor, marked: true };
    }
    return fallback;
}

// Même lecture, sans l'indicateur « marked » : { root, minor }. minor ne vaut true que pour une tonalité posée par un marqueur
// de modulation ; la tonalité de la grille elle-même est toujours rendue avec minor = false (voir localKeyMinor).
function localKey(flatMeasures, index, half = 0, excludeSelf = false, mainKey = 0) {
    const { root, minor } = localKeyInfo(flatMeasures, index, half, excludeSelf, mainKey);
    return { root, minor };
}

// La tonalité en vigueur est-elle à tierce mineure ? Un marqueur de modulation le dit ; sinon c'est le mode de la grille
// (mainQuality : aeolian, dorian, phrygian, locrian).
function localKeyMinor(flatMeasures, index, half = 0, excludeSelf = false, mainKey = 0, mainQuality = 'ionian') {
    const k = localKeyInfo(flatMeasures, index, half, excludeSelf, mainKey);
    return k.marked ? k.minor : HARM_MINOR_MODES.includes(mainQuality);
}

// Gamme (demi-tons depuis la tonique) de la tonalité en vigueur : celle du mode de la grille, ou majeure / mineure naturelle
// quand un marqueur de modulation a posé une autre tonalité.
function localKeyScale(flatMeasures, index, half = 0, excludeSelf = false, mainKey = 0, mainQuality = 'ionian') {
    const k = localKeyInfo(flatMeasures, index, half, excludeSelf, mainKey);
    if (k.marked) return HARM_MODE_SCALES[k.minor ? 'aeolian' : 'ionian'];
    return HARM_MODE_SCALES[mainQuality] || HARM_MODE_SCALES.ionian;
}

// Accord pivot : une étiquette double « ii = iv » se lit à gauche dans la tonalité que l'on quitte, à droite dans celle où l'on
// entre. Chaque moitié est donc réécrite selon le mode de SA tonalité (minorBefore / minorAfter) ; une étiquette simple suit minorAfter.
const PIVOT_SEP = ' = ';
function isPivotLabel(label) { return typeof label === 'string' && label.includes(PIVOT_SEP); }
function convertFnLabel(label, convention, minorBefore, minorAfter) {
    if (!isPivotLabel(label)) return convertRomanLabel(label, convention, minorAfter);
    const parts = label.split(PIVOT_SEP);
    return parts.map((p, i) => convertRomanLabel(p, convention, i === parts.length - 1 ? minorAfter : minorBefore)).join(PIVOT_SEP);
}

// opts (facultatif) : { convention: 'jazz' (par défaut) | 'classic', mainQuality, keyMinor }.
//   convention : chiffrage des degrés en tonalité mineure (♭III ♭VI ♭VII en jazz, III VI VII en classique) ;
//   mainQuality : mode de la grille, pour savoir si la tonalité de repli est mineure ;
//   keyMinor : la tonalité imposée par keyOverride est-elle mineure ?
// Une fonction choisie par l'utilisateur (fnLabel) est enregistrée en chiffrage jazz : elle est réécrite à l'affichage.
function harmonicFunctionLabel(measure, flatMeasures, index, half = 0, keyOverride = null, mainKey = 0, opts = {}) {
    const convention = opts && opts.convention === 'classic' ? 'classic' : 'jazz';
    let tonic, minor;
    if (Number.isInteger(keyOverride)) { tonic = keyOverride; minor = !!(opts && opts.keyMinor); }
    else {
        const k = localKeyInfo(flatMeasures, index, half, false, mainKey);
        tonic = k.root;
        minor = k.marked ? k.minor : HARM_MINOR_MODES.includes(opts && opts.mainQuality);
    }
    const minorRef = convention === 'classic' && minor;
    if (measure.fnLabel && measure.fnFree) return measure.fnLabel; // texte libre : affiché tel quel, jamais converti
    if (measure.fnLabel) { // fonction choisie par l'utilisateur
        const before = (isPivotLabel(measure.fnLabel) && !Number.isInteger(keyOverride))
            ? localKeyMinor(flatMeasures, index, half, true, mainKey, opts && opts.mainQuality) : minor;
        return convertFnLabel(measure.fnLabel, convention, before, minor);
    }
    const root = ((measure.rootIndex - tonic) % 12 + 12) % 12;
    const chordId = measure.chordId || '';
    // Degré chromatique exact (♭II, ♭III, ♭VI, ♭VII… et non « #I », « #II », « #V », « #VI ») ;
    // majuscule pour les accords majeurs / dominants, minuscule pour les mineurs et diminués ;
    // ø = demi-diminué (m7♭5), ° = diminué (triade ou septième diminuée).
    const cinfo = HARM_THEORY.chordInfo(chordId);
    const lowerCase = !!cinfo && cinfo.minorish;
    let degreeLabel = romanDeg(root, lowerCase, minorRef);
    if (cinfo && cinfo.fam === 'hdim') degreeLabel += 'ø';
    else if (cinfo && cinfo.fam === 'dim') degreeLabel += '°';

    if (cinfo && (cinfo.fam === 'dom' || cinfo.fam === 'aug')) {
        const keyScale = localKeyScale(flatMeasures, index, half, false, mainKey, (opts && opts.mainQuality) || 'ionian');
        const scale = Number.isInteger(keyOverride) ? HARM_MODE_SCALES[minor ? 'aeolian' : 'ionian'] : keyScale;
        const sec = secondaryDominantReading(measure, nextTarget(measure, followingChords(flatMeasures, index, half, 2), cinfo.sus4), tonic, scale, cinfo.sus4);
        if (sec) return sec.target === null ? sec.kind : `${sec.kind}/${romanDeg(sec.target, sec.targetMinor, minorRef)}`;
    }
    return degreeLabel;
}

// Accord visé par une dominante : le prochain accord différent ; une dominante suspendue qui se résout d'abord sur elle-même
// (G7sus4 → G7 → C) vise l'accord d'après.
function nextTarget(chord, after, sus) {
    const [a, b] = after;
    return (sus && a && b && a.rootIndex === chord.rootIndex && chordFamily(a.chordId) === 'dom') ? b : a;
}

// Dominante secondaire ou substitut de triton, lu dans les accords eux-mêmes (aucun champ de la grille n'est nécessaire) :
// l'accord de dominante `chord` mène-t-il à `next`, le prochain accord différent (voir nextTarget) ?
//  - une quarte plus haut : V/x ; un demi-ton plus bas : subV/x, si sa fondamentale est étrangère à la gamme
//    (♭VI7 → V en mineur, ♭II7 → I en phrygien restent des degrés) ; subV tout court quand il mène à la tonique ;
//  - hors de la gamme (scale), x ne compte que s'il est un accord stable : C7 → F en ré majeur se lit V/♭III, mais dans une suite
//    de dominantes étrangères (A♭7 → D♭7 en do) chaque accord reste un degré ;
//  - I7 → IV7 reste I : c'est la tonique dominante du blues, pas une dominante de IV.
// Renvoie { kind: 'V' | 'subV', target (demi-tons depuis la tonique ; null = la tonique), targetMinor }, ou null.
function secondaryDominantReading(chord, next, tonic, scale, sus = false) {
    if (!next) return null;
    const mod = (n) => ((n % 12) + 12) % 12;
    const r = mod(chord.rootIndex - tonic), t = mod(next.rootIndex - tonic), d = mod(next.rootIndex - chord.rootIndex);
    const tinfo = HARM_THEORY.chordInfo(next.chordId);
    if (!tinfo || tinfo.fam === 'dim') return null;
    const targetDom = tinfo.fam === 'dom' || tinfo.fam === 'aug';
    const inScale = (n) => !Array.isArray(scale) || scale.includes(n);
    if (!inScale(t) && (targetDom || d !== 5)) return null;
    if (d === 5) return (t === 0 || (r === 0 && targetDom)) ? null : { kind: 'V', target: t, targetMinor: tinfo.minorish };
    if (d === 11 && !sus && !(Array.isArray(scale) && scale.includes(r))) return { kind: 'subV', target: t === 0 ? null : t, targetMinor: tinfo.minorish };
    return null;
}

// Accords DIFFÉRENTS qui suivent l'accord d'une mesure (ou de sa 2e moitié, half = 1) dans la grille : au plus `count`
// { rootIndex, chordId }. Une mesure à deux accords compte pour deux ; un accord répété (2 mesures de D7, par exemple)
// n'est compté qu'une fois, et l'accord de départ lui-même est ignoré s'il se répète. Sert à lire les chaînes de dominantes.
function followingChords(flatMeasures, index, half = 0, count = 2) {
    const out = [];
    if (!Array.isArray(flatMeasures) || !(index >= 0) || index >= flatMeasures.length) return out;
    const start = flatMeasures[index];
    const startChord = (half === 1 && start.split) ? start.split : start;
    let last = { rootIndex: startChord.rootIndex, chordId: startChord.chordId };
    const push = (c) => {
        if (out.length >= count || !c) return;
        if (c.rootIndex === last.rootIndex && c.chordId === last.chordId) return;
        last = { rootIndex: c.rootIndex, chordId: c.chordId };
        out.push({ ...last });
    };
    if (half === 0 && start.split) push(start.split);
    for (let j = index + 1; j < flatMeasures.length && out.length < count; j++) {
        push(flatMeasures[j]);
        if (flatMeasures[j].split) push(flatMeasures[j].split);
    }
    return out;
}

// Degrés qu'un accord pivot peut occuper dans la tonalité d'arrivée : [degré, demi-tons depuis la tonique, tonalité mineure].
// Les degrés sont écrits en chiffrage jazz, comme toutes les étiquettes enregistrées. Le 4e champ (true) marque les lectures
// peu parlantes (v et ♭VII d'une tonalité mineure), proposées seulement si la suite de la grille mène vraiment à cette tonalité.
const PIVOT_DEGREES = {
    min: [['ii', 2, false], ['iii', 4, false], ['vi', 9, false], ['i', 0, true], ['iv', 5, true], ['v', 7, true, true]],
    maj: [['I', 0, false], ['IV', 5, false], ['V', 7, false], ['♭III', 3, true], ['♭VI', 8, true], ['♭VII', 10, true, true]],
    hdim: [['viiø', 11, false], ['iiø', 2, true]],
    dim: [['vii°', 11, false], ['ii°', 2, true]]
};

// Cadence (dominante → tonique) vers la tonalité { root, minor } parmi les accords qui suivent : [dominante, tonique], ou null.
// Une dominante sans septième (simple triade) ne compte que si elle est étrangère à la tonalité de départ (isForeign) :
// en do majeur, C → F n'est pas une cadence en fa.
function cadenceTo(after, root, minor, isForeign) {
    const list = Array.isArray(after) ? after : [];
    for (let i = 0; i + 1 < list.length; i++) {
        const d = list[i], t = list[i + 1];
        if (t.rootIndex !== root || chordFamily(t.chordId) !== (minor ? 'min' : 'maj')) continue;
        const iv = ((d.rootIndex - root) % 12 + 12) % 12, fam = chordFamily(d.chordId);
        if (iv === 7 && (fam === 'dom' || fam === 'aug')) return [d, t];
        if (iv === 11 && (fam === 'dim' || fam === 'hdim')) return [d, t];
        if (iv === 7 && fam === 'maj' && isForeign(d)) return [d, t];
    }
    return null;
}

// Lectures possibles d'un accord dans la tonalité de la grille : degré diatonique, dominantes secondaires,
// substitutions, emprunts modaux, accords de passage / chromatisme et modulations.
// next : accord de la mesure suivante (pour les accords d'approche chromatique), ou null.
function functionAlternatives(chord, next = null, keyOverride = null, env = {}) {
    const { mainKey, rootLabels } = env;
    // env.scale (facultatif) : gamme de la tonalité en vigueur ; un accord dont les notes y sont toutes est diatonique, pas « emprunté »
    const diatonicIn = (r, triad) => Array.isArray(env.scale) && triad.every(n => env.scale.includes((r + n) % 12));
    // Tierce de la tonalité en vigueur, quand sa gamme est connue (sinon on propose toujours le passage au mode parallèle)
    const keyHasMinorThird = Array.isArray(env.scale) && env.scale.includes(3) && !env.scale.includes(4);
    const keyHasMajorThird = Array.isArray(env.scale) && env.scale.includes(4) && !env.scale.includes(3);
    const key = Number.isInteger(keyOverride) ? keyOverride : mainKey;
    const r = ((chord.rootIndex - key) % 12 + 12) % 12;
    const R = (t, lower) => romanDeg(t, lower);
    const K = (t) => rootLabels[(key + ((t % 12) + 12) % 12) % 12];
    const mod = (n) => ((n % 12) + 12) % 12;
    const fam = chordFamily(chord.chordId);
    const diatonic = [0, 2, 4, 5, 7, 9, 11];
    const groups = [];
    const seen = new Set();
    const add = (title, items) => {
        const clean = items.filter(it => it && it.label && !seen.has(it.label) && seen.add(it.label));
        if (clean.length) groups.push({ title, items: clean });
    };
    const it = (label, desc, mod = null) => ({ label, desc, mod }); // mod : { root, minor } = nouvelle tonalité si la lecture est une modulation
    const mk = (t, minor = false) => ({ root: (key + mod(t)) % 12, minor });
    // Cible d'une lecture « X/cible » (V7/ii, subV7/ii, ii/ii, vii°7/ii…) : en minuscules quand l'accord qui suit réellement
    // (le prochain accord différent, ou celui d'après pour le ii d'un ii–V secondaire) est cette cible et qu'il est mineur ou
    // demi-diminué, comme dans le chiffrage automatique (harmonicFunctionLabel) : D7 → Gm se lit V7/ii, D7 → G reste V7/II.
    // Sans accord suivant connu, la cible reste en majuscules (un accord de dominante ne dit pas si sa cible est mineure).
    const afterList = (Array.isArray(env.after) && env.after.length) ? env.after : (next ? [next] : []);
    const isMinorTarget = (c, t) => !!c && mod(c.rootIndex - key) === mod(t) && ['min', 'hdim'].includes(chordFamily(c.chordId));
    const T = (t, depth = 0) => R(t, isMinorTarget(afterList[depth], t));

    // --- Fonction T / SD / D ---
    const tsd = { maj: { 0: 'T', 5: 'SD' }, min: { 2: 'SD', 4: 'T', 9: 'T' }, dom: { 7: 'D' }, aug: { 7: 'D' }, hdim: { 11: 'D' }, dim: { 11: 'D' } }[fam] || {};
    if (tsd[r]) {
        const txt = { T: 'Tonique : repos, stabilité', SD: 'Sous-dominante (prédominante) : éloignement, prépare la dominante', D: 'Dominante : tension, appelle la résolution sur la tonique' }[tsd[r]];
        add('Fonction (T / SD / D)', [it(tsd[r], txt)]);
    }

    // --- Tonalité en vigueur nommée (« V7 de Gm ») : après une modulation ou un accord pivot (env.marked), pour rappeler dans
    // quelle tonalité on se trouve. Le marqueur posé est celui de la tonalité déjà en vigueur : l'analyse de la suite ne change pas.
    if (env.marked) {
        const isDom = fam === 'dom' || fam === 'aug';
        const named = isDom ? r === 7 : (r === 11 || !Array.isArray(env.scale) || env.scale.includes(r));
        if (named) {
            const suf = isDom ? ((HARM_THEORY.chordInfo(chord.chordId) || {}).sus4 ? '7sus' : (fam === 'aug' ? '+' : '7'))
                : fam === 'hdim' ? 'ø' : fam === 'dim' ? (chord.chordId === 'dim7' ? '°7' : '°') : '';
            const lab = `${R(r, !isDom && fam !== 'maj')}${suf}`;
            const keyName = K(0) + (keyHasMinorThird ? 'm' : '');
            add('Tonalité en vigueur', [it(`${lab} de ${keyName}`, `Degré dans la tonalité où l'on se trouve, avec son nom ; la suite se lit toujours en ${keyName}`, mk(0, keyHasMinorThird))]);
        }
    }

    // --- Accords pivots : l'accord appartient à la fois à la tonalité en vigueur et à la nouvelle (« ii = iv ») ---
    // On ne garde que les tonalités dont la gamme contient toutes les notes de l'accord. Celles où la suite de la grille
    // cadence vraiment (env.after) passent en tête, avec la cadence trouvée.
    const pivotChord = HARM_THEORY.lookupChord(chord.chordId);
    const tones = (pivotChord && Array.isArray(pivotChord.notes)) ? pivotChord.notes.map(n => mod(n)) : [];
    const pivotSuffix = { hdim: 'ø', dim: '°' }[fam] || '';
    const fromKey = K(0) + (keyHasMinorThird ? 'm' : '');
    const isForeign = (c) => Array.isArray(env.scale) && !((HARM_THEORY.lookupChord(c.chordId) || {}).notes || []).every(n => env.scale.includes(mod(c.rootIndex - key + n)));
    const pivotItems = (tones.length ? (PIVOT_DEGREES[fam] || []) : []).map(([deg, off, minor, onlyIfConfirmed]) => {
        const t = mod(r - off);
        if (t === 0) return null; // même tonique : ce n'est pas un pivot
        const scale = HARM_MODE_SCALES[minor ? 'aeolian' : 'ionian'];
        if (!tones.every(n => scale.includes(mod(off + n)))) return null;
        const cad = cadenceTo(env.after, (key + t) % 12, minor, isForeign);
        if (onlyIfConfirmed && !cad) return null;
        const from = R(r, !['maj'].includes(fam)) + pivotSuffix;
        const pivot = { from, to: deg, fromKey, toKey: K(t) + (minor ? 'm' : ''), cadence: cad ? cad.map(c => chordSymbol(c, rootLabels)).join(' → ') : '' };
        return { ...it(`${from}${PIVOT_SEP}${deg}`, pivotDesc(pivot, from, deg), mk(t, minor)), pivot };
    }).filter(Boolean).sort((a, b) => (b.pivot.cadence ? 1 : 0) - (a.pivot.cadence ? 1 : 0));
    const addPivots = () => add('Accords pivots', pivotItems);

    if (fam === 'dom' || fam === 'aug') {
        const isSus4 = !!(HARM_THEORY.chordInfo(chord.chordId) || {}).sus4;
        const suf = isSus4 ? '7sus' : (fam === 'aug' ? '+' : '7');
        const tSec = mod(r + 5);
        // Chaîne de dominantes (cycle des quintes) : quand l'accord qui suit est lui-même une dominante une quarte plus haut,
        // cet accord est « la dominante de la dominante ». Y = accord suivant, Z = celui qui vient après Y.
        // Ex. en Si♭ : D7 → G7 → C7 → F7 → B♭ ; G7 se lit V7/II (il mène à C7) et D7 se lit V7/V7/II (il mène à G7).
        // Pas de lecture « en chaîne » si Y mène à la tonique (D7 → G7 → C : c'est déjà V7/V) ni si Y ne résout pas une quinte plus bas.
        const after = Array.isArray(env.after) ? env.after : [];
        const Y = after[0], Z = after[1];
        const isDomFam = (id) => { const f = chordFamily(id); return f === 'dom' || f === 'aug'; };
        let chainItem = null;
        if (r !== 7 && Y && Z && isDomFam(Y.chordId) && mod(Y.rootIndex - chord.rootIndex) === 5 && mod(Z.rootIndex - Y.rootIndex) === 5) {
            const tY = mod(Y.rootIndex - key), tZ = mod(Z.rootIndex - key);
            const zMinor = chordFamily(Z.chordId) === 'min';
            if (tZ !== 0) {
                const zName = K(tZ) + (zMinor ? 'm' : (isDomFam(Z.chordId) ? '7' : ''));
                chainItem = it(`V${suf}/V7/${R(tZ, zMinor)}`,
                    `Chaîne de dominantes : dominante de ${K(tY)}7, lui-même V7/${R(tZ, zMinor)} ; cycle des quintes ${K(r)}7 → ${K(tY)}7 → ${zName}`);
            }
        }
        add('Dominantes', [
            r === 7 ? it('V' + suf, 'Dominante principale : tend vers la tonique I') : null,
            r !== 7 ? it(`V${suf}/${T(tSec)}`, `Dominante secondaire (tonicisation) : résout sur ${T(tSec)} (${K(tSec)}), une quinte plus bas`) : null,
            chainItem
        ]);
        // Chiffrage par degré des dominantes étendues (cycle de dominantes : III7 – VI7 – II7 – V7 – I) : II7, III7, VI7 et VII7,
        // c'est-à-dire les degrés où la gamme porte un accord mineur ou diminué. I7, IV7, ♭III7 et ♭VI7 sont traités plus bas
        // (emprunts modaux), V7 est la dominante principale.
        if ([2, 4, 9, 11].includes(r)) add('Degré', [
            it(`${R(r)}${suf}`, `Dominante sur le degré ${R(r)} (${K(r)}) : dominante étendue du cycle des quintes, résout sur ${T(tSec)} (${K(tSec)})`)
        ]);
        const tTri = mod(r + 11);
        const tBd = mod(r + 2);
        add('Substitutions', [
            it(`subV${suf}/${T(tTri)}`, `Substitut de triton : remplace V7/${T(tTri)} ; sa fondamentale descend d'un demi-ton sur ${T(tTri)} (${K(tTri)})`),
            (fam === 'dom' && !isSus4) ? it(tBd === 0 ? '♭VII7' : `♭VII7/${T(tBd)}`, `Dominante « backdoor » (♭VII7) : résout par la sous-dominante mineure sur ${T(tBd)} (${K(tBd)})`) : null
        ]);
        add('Emprunts modaux', [
            r === 0 ? it('I7', 'Tonique dominante : couleur blues / mixolydienne') : null,
            r === 5 ? it('IV7', 'Sous-dominante dominante : couleur blues') : null,
            r === 3 ? it('♭III7', 'Dominante d\'emprunt (♭III7), couleur blues mineur') : null,
            r === 8 ? it('♭VI7', 'Sixte augmentée (♭VI7) : conduit à V') : null
        ]);
        if (r !== 7) {
            const modItems = [it(`V${suf} de ${K(tSec)}`, `Modulation : cet accord devient la dominante de la nouvelle tonalité de ${K(tSec)}`, mk(tSec))];
            // Un accord de dominante ne dit pas si sa cible est majeure ou mineure : quand l'accord qui suit (le prochain accord
            // différent) est un accord mineur sur la tonique visée, on propose aussi la modulation en mode mineur (V7 de Dm).
            const target = (Array.isArray(env.after) && env.after[0]) || next;
            if (target && chordFamily(target.chordId) === 'min' && mod(target.rootIndex - chord.rootIndex) === 5) {
                modItems.push(it(`V${suf} de ${K(tSec)}m`, `Modulation en ${K(tSec)} mineur : cet accord devient la dominante de la nouvelle tonalité de ${K(tSec)} mineur (l'accord suivant est mineur)`, mk(tSec, true)));
            }
            add('Modulation', modItems);
        }
    } else if (fam === 'min') {
        const degreeInfo = {
            0: ['i', 'Tonique mineure (mode parallèle)'],
            1: ['♭ii', 'Accord chromatique (♭ii) : voisin chromatique de i'],
            2: ['ii', 'Sous-dominante : prépare V7 (ii–V–I)'],
            3: ['♭iii', 'Emprunt au mode parallèle mineur'],
            4: ['iii', 'Tonique relative : relie I à IV ou vi'],
            5: ['iv', 'Sous-dominante mineure : emprunt au mode parallèle mineur'],
            6: ['♯iv', 'Accord chromatique'],
            7: ['v', 'Dominante mineure : couleur modale (mixolydien / éolien)'],
            8: ['♭vi', 'Emprunt au mode parallèle mineur'],
            9: ['vi', 'Substitut de tonique : relatif mineur de I'],
            10: ['♭vii', 'Emprunt (couleur dorienne / éolienne)'],
            11: ['vii', 'Accord chromatique']
        }[r];
        if (r === 5 && diatonicIn(r, [0, 3, 7])) degreeInfo[1] = 'Sous-dominante mineure : accord diatonique de la gamme';
        add('Degré', [it(degreeInfo[0], degreeInfo[1])]);
        const tIi = mod(r - 2);
        if (r !== 2) add('Dominantes secondaires', [it(`ii/${T(tIi, 1)}`, `Le ii d'un ii–V secondaire : mène à V7/${T(tIi, 1)} puis ${T(tIi, 1)} (${K(tIi)})`)]);
        const pivots = [
            [mod(r + 10), 'ii', `ii de ${K(r + 10)}`, 'sous-dominante'],
            [mod(r + 8), 'iii', `iii de ${K(r + 8)}`, 'tonique relative'],
            [mod(r + 3), 'vi', `vi de ${K(r + 3)}`, 'relatif mineur']
        ].filter(x => x[0] !== 0).map(x => it(x[2], `Modulation (accord pivot) : ${x[1]} de ${K(x[0])}, rôle de ${x[3]} dans la nouvelle tonalité`, mk(x[0])));
        // Sur la tonique en vigueur (r = 0), « i (Xm) » signifie : passage au mode parallèle mineur, la tonique restant la même.
        // Inutile de le proposer si la tonalité en vigueur est déjà à tierce mineure.
        const toParallelMinor = r === 0 && !keyHasMinorThird;
        const tIv = mod(r + 7);
        addPivots();
        add('Modulation', [...pivots, tIv !== 0 ? it(`iv de ${K(tIv)}m`, `Modulation en ${K(tIv)} mineur : cet accord en devient la sous-dominante`, mk(tIv, true)) : null, (r !== 0 || toParallelMinor) ? it(`i (${K(r)}m)`, toParallelMinor ? `Passage en ${K(0)} mineur (tonalité parallèle) : même tonique, nouveau mode ; les accords suivants se lisent en ${K(0)} mineur` : `Modulation en ${K(r)} mineur : cet accord en devient la tonique`, mk(r, true)) : null]);
    } else if (fam === 'maj') {
        const degreeInfo = {
            0: ['I', 'Tonique'],
            1: ['♭II', 'Sixte napolitaine : accord de ♭II qui précède V'],
            2: ['II', 'II majeur (lydien) : dominante secondaire V/V sans septième'],
            3: ['♭III', 'Emprunt au mode parallèle mineur'],
            4: ['III', 'III majeur : V/vi sans septième'],
            5: ['IV', 'Sous-dominante'],
            6: ['♯IV', 'Accord chromatique'],
            7: ['V', 'Dominante (accord majeur sur V)'],
            8: ['♭VI', 'Emprunt au mode parallèle mineur'],
            9: ['VI', 'VI majeur : V/ii sans septième'],
            10: ['♭VII', 'Emprunt au mode parallèle mineur / couleur mixolydienne'],
            11: ['VII', 'Accord chromatique']
        }[r];
        const diatonicRole = { 3: 'Médiante : accord diatonique de la gamme (relatif majeur de la tonique)', 8: 'Sus-dominante : accord diatonique de la gamme',
            10: 'Sous-tonique : accord diatonique de la gamme, sans sensible (couleur éolienne / mixolydienne)' }[r];
        if (diatonicRole && diatonicIn(r, [0, 4, 7])) degreeInfo[1] = diatonicRole;
        add('Degré', [it(degreeInfo[0], degreeInfo[1])]);
        const tIv = mod(r + 7), tV = mod(r + 5);
        addPivots();
        add('Modulation', [
            // Sur la tonique en vigueur (r = 0) : passage au mode parallèle majeur, sauf si la tonalité en vigueur est déjà majeure.
            r !== 0 ? it(`I de ${K(r)}`, `Modulation : cet accord devient la tonique de ${K(r)} majeur`, mk(r))
                : (!keyHasMajorThird ? it(`I de ${K(0)}`, `Passage en ${K(0)} majeur (tonalité parallèle) : même tonique, nouveau mode ; les accords suivants se lisent en ${K(0)} majeur`, mk(0)) : null),
            tIv !== 0 ? it(`IV de ${K(tIv)}`, `Modulation (accord pivot) : sous-dominante de ${K(tIv)}`, mk(tIv)) : null,
            (chord.chordId === 'majTriad' && tV !== 0) ? it(`V de ${K(tV)}`, `Modulation : dominante (triade) de ${K(tV)}`, mk(tV)) : null
        ]);
    } else if (fam === 'hdim') {
        const tIi = mod(r - 2);
        add('Dominantes secondaires', [
            r === 11 ? it('viiø', 'Sensible demi-diminuée : fonction de dominante (V7 sans fondamentale) vers I') : null,
            it(tIi === 0 ? 'iiø' : `iiø/${R(tIi, true)}`, tIi === 0 ? 'Emprunt au mineur parallèle : iiø – V7(♭9) – i' : `ii–V mineur : iiø – V7(♭9) – ${R(tIi, true)} ; tonicisation de ${R(tIi, true)} (${K(tIi)} mineur)`)
        ]);
        addPivots();
        add('Modulation', [it(`iiø de ${K(tIi)}m`, `Modulation en ${K(tIi)} mineur : cet accord en devient le iiø`, mk(tIi, true))]);
    } else if (fam === 'dim') {
        const tg = [1, 4, 7, 10].map(n => mod(r + n));
        add('Dominantes secondaires', tg.map(t => it(t === 0 ? 'vii°7' : `vii°7/${T(t)}`, `Remplace V7(♭9) de ${T(t)} (${K(t)}) : résolution par demi-ton ascendant sur ${T(t)}`)));
        const lo = mod(r - 1), hi = mod(r + 1);
        const passing = [];
        if (diatonic.includes(lo) && diatonic.includes(hi)) {
            passing.push(it(`♯${R(lo)}°7`, `Dim7 de passage ascendant entre ${R(lo)} et ${R(hi)} (notation en dièse)`));
            passing.push(it(`♭${R(hi)}°7`, `Dim7 de passage descendant entre ${R(hi)} et ${R(lo)} (notation en bémol)`));
        }
        if (diatonic.includes(r) && r !== 11) passing.push(it(`${R(r)}°7`, `Accord diminué auxiliaire (broderie) du degré ${R(r)}`));
        add('Accords de passage', passing);
        addPivots();
    }

    // --- Accords d'approche chromatique (selon l'accord qui suit) ---
    if (next) {
        const d = mod(next.rootIndex - chord.rootIndex);
        const tn = mod(next.rootIndex - key);
        const tnL = R(tn, isMinorTarget(next, tn)); // l'accord suivant est la cible même de l'approche
        if (d === 1) add('Accords de passage', [it(`↗ ${tnL}`, `Accord d'approche chromatique : monte d'un demi-ton vers ${tnL} (${K(tn)})`)]);
        if (d === 11) add('Accords de passage', [it(`↘ ${tnL}`, `Accord d'approche chromatique : descend d'un demi-ton vers ${tnL} (${K(tn)})`)]);
    }
    return groups;
}

// Explication d'un accord pivot ; from / to : les deux degrés, déjà écrits dans la convention voulue.
function pivotDesc(p, from, to) {
    return `${from} de ${p.fromKey} et ${to} de ${p.toKey} : la suite se lit en ${p.toKey}${p.cadence ? ` (confirmé par ${p.cadence})` : ''}`;
}

// Lectures proposées (functionAlternatives, écrites en chiffrage jazz et enregistrées telles quelles) mises en forme pour
// l'affichage selon la convention : chaque lecture garde `label` / `desc` d'origine et reçoit `shownLabel` / `shownDesc`.
function displayAlternatives(groups, convention, minor) {
    const plain = (i) => ({ ...i, shownLabel: convertRomanLabel(i.label, convention, minor), shownDesc: convertRomanText(i.desc, convention, minor) });
    return groups.map(g => ({ ...g, items: g.items.map(i => {
        if (!i.pivot) return plain(i);
        const shownLabel = convertFnLabel(i.label, convention, minor, !!(i.mod && i.mod.minor));
        const [from, to] = shownLabel.split(PIVOT_SEP);
        return { ...i, shownLabel, shownDesc: pivotDesc(i.pivot, from, to) };
    }) }));
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { jazzChordNotation, chordSymbol, chordSymbolHtml, gridRootName, gridRootNames, glyphHtml, localKey, localKeyInfo, localKeyMinor, localKeyScale, harmonicFunctionLabel, functionAlternatives, displayAlternatives, followingChords, isPivotLabel, convertFnLabel, cadenceTo, secondaryDominantReading };
}
