// grid/edit-ops.js — opérations d'édition sur une grille d'accords, sans DOM ni état d'interface :
// isoler une mesure dans son bloc, fusionner les blocs voisins identiques, supprimer / insérer / dupliquer / transposer des mesures,
// poser des signes de reprise, enregistrer une fonction tonale, repères de partie automatiques.
// Toutes les fonctions reçoivent le tableau `grid` (liste de blocs) et le MODIFIENT en place, comme le faisait le moteur ;
// sélection, pile d'annulation et rafraîchissement de l'écran restent dans index.html.
// Un bloc : { rootIndex, chordId, scaleId, measures, split?, bassRootIndex?, repeatStart?, repeatEnd?, volta?, segno?, coda?, toCoda?, fine?, jump?, feel?, tempo?, byPass?, partStart?, fnLabel?, fnFree?, modKey?, note?, noteSpan? }
// Les mesures sont numérotées à partir de 1 (comme flatMeasureList). Chargé par index.html via <script src="grid/edit-ops.js">
// (après grid/play-order.js et grid/grid-format.js) et testé par grid/edit-ops.test.js.

// Triades (theory.js) : globales en navigateur, à charger sous Node.
const { triadOf: EO_triadOf, scaleFits: EO_scaleFits, TRIAD_IDS: EO_TRIAD_IDS } = (typeof triadOf !== 'undefined')
    ? { triadOf, scaleFits, TRIAD_IDS }
    : require('../theory.js');

// Sous Node, les dépendances se chargent ; en navigateur ce sont des globaux (autres fichiers de grid/ et band/).
if (typeof flatMeasureList === 'undefined' && typeof require === 'function') {
    var { flatMeasureList, effectiveVolta } = require('./play-order.js');
}
// isPartLabel est une constante globale (grid/grid-format.js) : on la reprend sous un nom propre à ce fichier.
const EDIT_IS_PART_LABEL = (typeof isPartLabel !== 'undefined') ? isPartLabel : require('./grid-format.js').isPartLabel;
// Longueur maximale d'une annotation de mesure et nettoyage de son texte mis en forme (grid/grid-format.js), repris sous des noms propres à ce fichier.
const EDIT_NOTE_MAX = (typeof MEASURE_NOTE_MAX !== 'undefined') ? MEASURE_NOTE_MAX : require('./grid-format.js').MEASURE_NOTE_MAX;
const EDIT_NOTE_SPAN_MAX = (typeof MEASURE_NOTE_SPAN_MAX !== 'undefined') ? MEASURE_NOTE_SPAN_MAX : require('./grid-format.js').MEASURE_NOTE_SPAN_MAX;
const EDIT_CLEAN_NOTE = (typeof sanitizeNoteHtml !== 'undefined') ? sanitizeNoteHtml : require('./grid-format.js').sanitizeNoteHtml;
// Étiquettes de fonction tonale : nettoyage (grid/grid-format.js), repris sous des noms propres à ce fichier.
const { cleanFnLabel: EDIT_CLEAN_FN, cleanFreeFn: EDIT_CLEAN_FREE_FN } = (typeof cleanFnLabel !== 'undefined') ? { cleanFnLabel, cleanFreeFn } : require('./grid-format.js');
if (typeof marksAt === 'undefined' && typeof require === 'function') {
    var { marksAt } = require('./play-order.js');
}
// Signes de renvoi (grid/play-order.js) : constantes globales en navigateur, reprises sous des noms propres à ce fichier.
const { NAV_START_KEYS: EO_NAV_START, NAV_END_KEYS: EO_NAV_END, isNavJump: EO_isNavJump } = (typeof NAV_JUMPS !== 'undefined')
    ? { NAV_START_KEYS, NAV_END_KEYS, isNavJump }
    : require('./play-order.js');
// Signes de renvoi d'un bloc (𝄋 ⊕ au début, To Coda / Fine / D.C. / D.S. à la fin) : copie et retrait.
function copyNavStart(from, to) { EO_NAV_START.forEach(k => { if (from[k]) to[k] = from[k]; }); }
function copyNavEnd(from, to) { EO_NAV_END.forEach(k => { if (from[k]) to[k] = from[k]; }); }
function deleteNav(st) { EO_NAV_START.concat(EO_NAV_END).forEach(k => { delete st[k]; }); }
if (typeof isSplit === 'undefined' && typeof require === 'function') {
    var { isSplit } = require('../band/band-helpers.js');
}
if (typeof romanDegByRank === 'undefined' && typeof require === 'function') {
    var { romanDegByRank, fnMinorRef } = require('./generation.js');
}

const EDIT_OPS_BUILD = '2026-12-17-b'; // numéro de version affiché par la page (détecte un fichier oublié lors d'une mise en ligne)
const cloneStep = (o) => JSON.parse(JSON.stringify(o));

// Repère de partie porté par la mesure m (liste à plat), seulement si elle ouvre son bloc ; '' sinon.
function partLabelOfMeasure(grid, m) {
    if (!m) return '';
    const st = grid[m.stepIndex];
    if (!st || m.measureInStep !== 1) return '';
    return EDIT_IS_PART_LABEL(st.partStart) ? st.partStart : '';
}

// Copie profonde des mesures from..to (numéros 1-based) sous forme de mesures isolées.
function measureItems(grid, from, to) {
    const effVolta = effectiveVolta(grid);
    return flatMeasureList(grid).slice(from - 1, to).map(m => {
        const it = { rootIndex: m.rootIndex, chordId: m.chordId, scaleId: m.scaleId };
        const stp = grid[m.stepIndex];
        if (stp.repeatStart && m.measureInStep === 1) it.repeatStart = true;
        if (stp.feel && m.measureInStep === 1) it.feel = stp.feel;
        if (stp.tempo !== undefined && m.measureInStep === 1) it.tempo = stp.tempo;
        if (stp.byPass && m.measureInStep === 1) it.byPass = cloneStep(stp.byPass);
        if (stp.partStart && m.measureInStep === 1) it.partStart = stp.partStart;
        if (stp.repeatEnd && m.measureInStep === stp.measures) it.repeatEnd = stp.repeatEnd;
        if (m.measureInStep === 1) copyNavStart(stp, it);
        if (m.measureInStep === stp.measures) copyNavEnd(stp, it);
        if (effVolta[m.stepIndex]) it.volta = effVolta[m.stepIndex];
        if (stp.fnLabel) { it.fnLabel = stp.fnLabel; if (stp.fnFree) it.fnFree = true; }
        if (stp.modKey) it.modKey = { ...stp.modKey };
        if (typeof stp.note === 'string' && stp.note) {
            it.note = stp.note; // annotation libre de la mesure (onglet Annotations)
            // Durée de l'annotation : bornée à ce qui est copié (elle ne doit pas déborder sur les mesures voisines du collage).
            const span = Math.min(Number(stp.noteSpan) || 1, to - m.measureNumber + 1);
            if (span > 1 && m.measureInStep === 1 && stp.measures === 1) it.noteSpan = span;
        }
        if (Number.isInteger(m.bassRootIndex)) it.bassRootIndex = m.bassRootIndex;
        if (m.harmonicFunction) it.harmonicFunction = m.harmonicFunction;
        if (m.split) it.split = { rootIndex: m.split.rootIndex, chordId: m.split.chordId, scaleId: m.split.scaleId };
        if (m.split && m.split.fnLabel) { it.split.fnLabel = m.split.fnLabel; if (m.split.fnFree) it.split.fnFree = true; }
        if (m.split && m.split.modKey) it.split.modKey = { ...m.split.modKey };
        if (m.split && Number.isInteger(m.split.bassRootIndex)) it.split.bassRootIndex = m.split.bassRootIndex;
        return it;
    });
}

// Isole une mesure dans son propre bloc (un bloc de 4 mesures devient jusqu'à 3 blocs) et renvoie l'index de ce bloc (-1 si absente).
function isolateMeasure(grid, measureNumber) {
    const m = flatMeasureList(grid).find(x => x.measureNumber === measureNumber);
    if (!m) return -1;
    const s = grid[m.stepIndex];
    if (s.measures === 1) return m.stepIndex;
    const base = cloneStep(s);
    delete base.split;
    const before = m.measureInStep - 1;
    const after = s.measures - m.measureInStep;
    const parts = [];
    if (before > 0) parts.push({ ...base, measures: before });
    const editedPos = parts.length;
    parts.push({ ...base, measures: 1 });
    if (after > 0) parts.push({ ...base, measures: after });
    // Début de reprise : seulement sur la première partie ; fin de reprise : seulement sur la dernière.
    parts.forEach(pt => { delete pt.repeatStart; delete pt.repeatEnd; delete pt.noteSpan; delete pt.feel; delete pt.tempo; delete pt.byPass; deleteNav(pt); });
    copyNavStart(s, parts[0]); copyNavEnd(s, parts[parts.length - 1]); // renvois : 𝄋 ⊕ au début du bloc, To Coda / Fine / D.S. à la fin
    if (s.noteSpan) parts[0].noteSpan = s.noteSpan; // durée de l'annotation : elle part du début du bloc
    if (s.repeatStart) parts[0].repeatStart = true;
    if (s.feel) parts[0].feel = s.feel; // indications Droit / Swing et tempo : posées au début du bloc
    if (s.tempo !== undefined) parts[0].tempo = s.tempo;
    if (s.byPass) parts[0].byPass = cloneStep(s.byPass);
    // Repère de partie : seulement sur la première partie du bloc éclaté
    parts.forEach(pt => { delete pt.partStart; });
    if (s.partStart) parts[0].partStart = s.partStart;
    if (s.repeatEnd) parts[parts.length - 1].repeatEnd = s.repeatEnd;
    grid.splice(m.stepIndex, 1, ...parts);
    return m.stepIndex + editedPos;
}

// Isole chaque mesure de la plage dans son propre bloc ; renvoie l'index des blocs extrêmes.
function isolateRange(grid, from, to) {
    for (let n = to; n >= from; n--) isolateMeasure(grid, n);
    const flat = flatMeasureList(grid);
    return { i0: flat[from - 1].stepIndex, i1: flat[to - 1].stepIndex };
}

// Coupe le bloc qui contient la mesure n juste avant elle (n devient la première mesure d'un bloc).
function splitBeforeMeasure(grid, n) {
    const m = flatMeasureList(grid).find(x => x.measureNumber === n);
    if (!m || m.measureInStep === 1) return;
    const st = grid[m.stepIndex];
    const base = cloneStep(st);
    delete base.split;
    const before = m.measureInStep - 1;
    const parts = [{ ...base, measures: before }, { ...base, measures: st.measures - before }];
    parts.forEach(pt => { delete pt.repeatStart; delete pt.repeatEnd; delete pt.noteSpan; delete pt.feel; delete pt.tempo; delete pt.byPass; deleteNav(pt); });
    copyNavStart(st, parts[0]); copyNavEnd(st, parts[1]);
    if (st.noteSpan) parts[0].noteSpan = st.noteSpan;
    if (st.repeatStart) parts[0].repeatStart = true;
    if (st.feel) parts[0].feel = st.feel;
    if (st.tempo !== undefined) parts[0].tempo = st.tempo;
    if (st.byPass) parts[0].byPass = cloneStep(st.byPass);
    if (st.repeatEnd) parts[1].repeatEnd = st.repeatEnd;
    parts.forEach(pt => { delete pt.partStart; });
    if (st.partStart) parts[0].partStart = st.partStart;
    grid.splice(m.stepIndex, 1, ...parts);
}

// Fusionne les blocs voisins identiques autour d'une zone modifiée (évite l'éparpillement en blocs d'1 mesure).
function mergeAround(grid, i0, i1) {
    // Le repère de partie ne compte pas dans la comparaison, mais un bloc qui ouvre une partie
    // n'est jamais absorbé par le précédent (sinon son repère serait perdu).
    // Même règle pour les indications Droit / Swing et de tempo : elles restent au début du bloc qui les porte.
    // Renvois : un bloc qui commence par 𝄋 / ⊕ n'est pas absorbé, un bloc qui finit par To Coda / Fine / D.C. / D.S. n'absorbe pas
    // le suivant ; sinon ils ne comptent pas dans la comparaison (le début reste au début, la fin passe à la fin du bloc fusionné).
    const strip = (o) => { const c = { ...o }; delete c.measures; delete c.partStart; delete c.feel; delete c.tempo; delete c.byPass; deleteNav(c); return JSON.stringify(c); };
    let i = Math.max(0, i0 - 1);
    let end = Math.min(grid.length - 1, i1 + 1);
    while (i < end && i < grid.length - 1) {
        const a = grid[i], b = grid[i + 1];
        const navBlocks = EO_NAV_START.some(k => b[k]) || EO_NAV_END.some(k => a[k]);
        if (!a.split && !b.split && !b.partStart && !b.feel && b.tempo === undefined && !b.byPass && !a.noteSpan && !b.noteSpan && !navBlocks && strip(a) === strip(b)) {
            a.measures += b.measures;
            copyNavEnd(b, a);
            grid.splice(i + 1, 1);
            end--;
        } else i++;
    }
}

// Supprime les mesures from..to. Un repère de partie supprimé passe à la mesure suivante si celle-ci n'en porte pas.
// Renvoie l'index du bloc qui occupe maintenant la place de la plage.
function deleteRange(grid, from, to) {
    const flat0 = flatMeasureList(grid);
    let lost = '';
    for (let n = from; n <= to; n++) { const lab = partLabelOfMeasure(grid, flat0[n - 1]); if (lab) lost = lab; }
    const nextM = flat0[to];
    const carry = (lost && nextM && !partLabelOfMeasure(grid, nextM)) ? lost : '';
    const { i0, i1 } = isolateRange(grid, from, to);
    grid.splice(i0, i1 - i0 + 1);
    if (carry && grid[i0]) grid[i0].partStart = carry;
    mergeAround(grid, i0 - 1, i0);
    return i0;
}

// Supprime une seule mesure (éditeur de mesure) : comme deleteRange, sans refusion des blocs voisins.
function deleteMeasureAt(grid, measureNumber) {
    const flat0 = flatMeasureList(grid);
    const lost = partLabelOfMeasure(grid, flat0[measureNumber - 1]);
    const nextM = flat0[measureNumber];
    const carry = (lost && nextM && !partLabelOfMeasure(grid, nextM)) ? lost : '';
    const idx = isolateMeasure(grid, measureNumber);
    if (idx >= 0) {
        grid.splice(idx, 1);
        if (carry && grid[idx]) grid[idx].partStart = carry;
    }
}

// Insère les mesures « items » (mesures isolées) juste après la mesure afterMeasure (0 = au début).
function insertItemsAfter(grid, afterMeasure, items) {
    if (!items.length) return;
    let at = 0;
    if (flatMeasureList(grid).length > 0 && afterMeasure >= 1) {
        const idx = isolateMeasure(grid, afterMeasure);
        at = idx + 1;
    }
    const steps = items.map(it => ({ ...cloneStep(it), measures: 1 }));
    grid.splice(at, 0, ...steps);
    mergeAround(grid, at - 1, at + steps.length);
}

// Copie de la mesure n insérée juste après elle (sans signes de reprise ni repère de partie) ; renvoie l'index isolé, ou -1.
function duplicateMeasureAfter(grid, measureNumber) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return -1;
    const cp = cloneStep(grid[idx]);
    delete cp.repeatStart; delete cp.repeatEnd; delete cp.volta; delete cp.partStart; delete cp.noteSpan; delete cp.feel; delete cp.tempo; delete cp.byPass; deleteNav(cp);
    grid.splice(idx + 1, 0, cp);
    return idx;
}

// Ajoute en fin de grille une mesure copiée de la dernière (sans reprises, fonction tonale ni repère de partie).
function appendCopyOfLast(grid) {
    const last = cloneStep(grid[grid.length - 1]);
    if (last.measures !== 1) delete last.split;
    delete last.repeatStart; delete last.repeatEnd; delete last.volta; delete last.feel; delete last.tempo; delete last.byPass; delete last.fnLabel; delete last.fnFree; delete last.modKey; delete last.partStart; delete last.note; delete last.noteSpan; deleteNav(last);
    last.measures = 1;
    grid.push(last);
}

// Mesure divisée en deux accords (split = true : le 2e accord démarre identique) ou entière. Renvoie l'index du bloc, ou -1.
function setMeasureSplit(grid, measureNumber, split) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return -1;
    const step = grid[idx];
    if (split) {
        if (!step.split) step.split = { rootIndex: step.rootIndex, chordId: step.chordId, scaleId: step.scaleId };
    } else delete step.split;
    return idx;
}

// Transpose les mesures from..to de delta demi-tons (0..11) : fondamentales, second accord d'une mesure divisée et basse.
// Les fonctions tonales choisies à la main sont retirées (elles étaient relatives à l'ancienne position).
function transposeRange(grid, from, to, delta) {
    const shift = (o) => {
        if (Number.isInteger(o.rootIndex)) o.rootIndex = (o.rootIndex + delta) % 12;
        if (Number.isInteger(o.bassRootIndex)) o.bassRootIndex = (o.bassRootIndex + delta) % 12;
        if (o.modKey) o.modKey = { ...o.modKey, root: (o.modKey.root + delta) % 12 };
        delete o.fnLabel; delete o.fnFree;
    };
    // On ne coupe un bloc que là où la plage commence ou se termine en son milieu : les blocs
    // entièrement transposés gardent leur nombre de mesures, leurs reprises et leurs fins.
    splitBeforeMeasure(grid, to + 1);
    splitBeforeMeasure(grid, from);
    const flat = flatMeasureList(grid);
    const i0 = flat[from - 1].stepIndex, i1 = flat[to - 1].stepIndex;
    for (let k = i0; k <= i1; k++) {
        const st = grid[k];
        shift(st);
        delete st.harmonicFunction;
        if (st.split) shift(st.split);
    }
    mergeAround(grid, i0 - 1, i1 + 1);
}

// Enregistre (ou retire, label = null) la fonction tonale choisie pour une mesure ou une moitié de mesure.
// mod : { root, minor } = lecture de type modulation (nouvelle tonalité jusqu'au marqueur suivant).
// free : étiquette écrite librement (`fnFree`), affichée telle quelle quel que soit le chiffrage ; elle ne module que si mod est donné.
function setFunctionLabel(grid, measureNumber, half, rawLabel, mod = null, free = false) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    const step = grid[idx];
    const target = (half === 1 && isSplit(step)) ? step.split : step;
    const label = rawLabel ? (free ? EDIT_CLEAN_FREE_FN : EDIT_CLEAN_FN)(String(rawLabel)) : '';
    if (label) target.fnLabel = label; else delete target.fnLabel;
    if (label && free) target.fnFree = true; else delete target.fnFree;
    if (label && mod && Number.isInteger(mod.root) && mod.root >= 0 && mod.root <= 11) target.modKey = { root: mod.root, minor: !!mod.minor };
    else delete target.modKey;
    mergeAround(grid, idx - 1, idx + 1);
}

// Annotation libre d'une mesure (onglet « Annotations » du mode Jam) : la mesure est isolée dans son propre bloc, qui porte
// le texte mis en forme (`note`, HTML restreint) comme il porterait une fonction tonale. Texte vide = annotation retirée. Renvoie l'index du bloc, ou -1.
function setMeasureNote(grid, measureNumber, text) {
    const clean = EDIT_CLEAN_NOTE(text, EDIT_NOTE_MAX); // texte mis en forme (HTML restreint) ; '' si aucun texte visible
    const flat = flatMeasureList(grid).find(x => x.measureNumber === measureNumber);
    if (!flat) return -1;
    if (!clean && !grid[flat.stepIndex].note) return flat.stepIndex; // rien à retirer : la structure des blocs reste intacte
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return -1;
    if (clean) grid[idx].note = clean; else { delete grid[idx].note; delete grid[idx].noteSpan; }
    mergeAround(grid, idx - 1, idx + 1);
    return idx;
}

// ----- Durée d'une annotation de mesure -----
// L'annotation est portée par un bloc (`note`) ; elle s'affiche sur les mesures de ce bloc et, si `noteSpan` est plus grand,
// sur `noteSpan` mesures à partir de la première mesure du bloc (une consigne qui vaut sur quelques mesures seulement).
// Quand plusieurs annotations couvrent une même mesure, c'est la plus proche (celle qui commence le plus tard) qui s'y affiche.
function noteCoverage(grid) {
    const flat = flatMeasureList(grid);
    const owners = new Array(flat.length).fill(null);
    let start = 1;
    grid.forEach((st, stepIndex) => {
        if (typeof st.note === 'string' && st.note) {
            const len = Math.max(st.measures, Math.min(Math.floor(Number(st.noteSpan)) || 1, EDIT_NOTE_SPAN_MAX));
            const end = Math.min(flat.length, start + len - 1);
            for (let n = start; n <= end; n++) owners[n - 1] = { stepIndex, startMeasure: start, endMeasure: end, span: end - start + 1 };
        }
        start += st.measures;
    });
    return owners;
}

// Toutes les annotations de mesure, dans l'ordre de la grille (export PDF) : [{ stepIndex, startMeasure, endMeasure, span, note }].
// L'étendue est celle de l'annotation elle-même (son bloc, ou `noteSpan` mesures), bornée à la fin de la grille.
function measureNotes(grid) {
    const total = flatMeasureList(grid).length;
    const out = [];
    let start = 1;
    grid.forEach((st, stepIndex) => {
        if (typeof st.note === 'string' && st.note) {
            const len = Math.max(st.measures, Math.min(Math.floor(Number(st.noteSpan)) || 1, EDIT_NOTE_SPAN_MAX));
            const end = Math.min(total, start + len - 1);
            out.push({ stepIndex, startMeasure: start, endMeasure: end, span: end - start + 1, note: st.note });
        }
        start += st.measures;
    });
    return out;
}

// Annotation affichée sur la mesure n : { stepIndex, startMeasure, endMeasure, span, note } ou null.
function noteOwnerAt(grid, measureNumber) {
    const o = noteCoverage(grid)[measureNumber - 1];
    return o ? { ...o, note: grid[o.stepIndex].note } : null;
}

// Fixe à `span` mesures (1 = une seule) la durée de l'annotation affichée sur la mesure n. Renvoie l'index de son bloc, ou -1 si cette mesure n'a pas d'annotation.
// Un ancien bloc de plusieurs mesures qui porte l'annotation est d'abord ramené à sa première mesure ; les copies identiques de l'annotation
// qui se trouvaient dans son ancienne étendue sont retirées (c'était la même annotation, répétée bloc par bloc).
function setMeasureNoteSpan(grid, measureNumber, span) {
    const owner = noteOwnerAt(grid, measureNumber);
    if (!owner) return -1;
    const total = flatMeasureList(grid).length;
    const want = Math.max(1, Math.min(Math.floor(Number(span)) || 1, EDIT_NOTE_SPAN_MAX, total - owner.startMeasure + 1));
    const text = owner.note;
    let idx = isolateMeasure(grid, owner.startMeasure);
    // Copies de la même annotation dans l'ancienne étendue : retirées (blocs voisins comme queue d'un ancien bloc éclaté).
    let lastTouched = idx;
    let at = 1;
    grid.forEach((st, i) => {
        if (i !== idx && at > owner.startMeasure && at <= owner.endMeasure && st.note === text) {
            delete st.note; delete st.noteSpan; lastTouched = Math.max(lastTouched, i);
        }
        at += st.measures;
    });
    if (want > grid[idx].measures) grid[idx].noteSpan = want; else delete grid[idx].noteSpan;
    mergeAround(grid, idx - 1, lastTouched + 1);
    return idx;
}

// Accords de la grille dans l'ordre de lecture : { measureNumber, half (0 ou 1), rootIndex, chordId }.
// Une mesure à deux accords en fournit deux (half 0 puis half 1).
function chordPositions(grid) {
    const out = [];
    flatMeasureList(grid).forEach(m => {
        out.push({ measureNumber: m.measureNumber, half: 0, rootIndex: m.rootIndex, chordId: m.chordId });
        if (m.split) out.push({ measureNumber: m.measureNumber, half: 1, rootIndex: m.split.rootIndex, chordId: m.split.chordId });
    });
    return out;
}

// Occurrences du MÊME accord (même fondamentale, même type) situées après l'accord (measureNumber, half), dans l'ordre de lecture.
// Renvoie [{ measureNumber, half }] ; vide si l'accord n'existe pas.
function laterChordOccurrences(grid, measureNumber, half = 0) {
    const all = chordPositions(grid);
    const at = all.findIndex(p => p.measureNumber === measureNumber && p.half === (half === 1 ? 1 : 0));
    if (at < 0) return [];
    const ref = all[at];
    return all.slice(at + 1)
        .filter(p => p.rootIndex === ref.rootIndex && p.chordId === ref.chordId)
        .map(p => ({ measureNumber: p.measureNumber, half: p.half }));
}

// Applique la fonction tonale `label` (null = retour au calcul automatique ; mod = { root, minor } pour une lecture de type
// modulation) à TOUTES les occurrences suivantes de l'accord (measureNumber, half), telle quelle : le choix de l'utilisateur
// l'emporte, y compris sur une lecture manuelle déjà posée. Les mesures gardent leur numéro. Renvoie le nombre d'occurrences modifiées.
function applyFunctionLabelToLater(grid, measureNumber, half, label, mod = null, free = false) {
    const targets = laterChordOccurrences(grid, measureNumber, half);
    targets.forEach(p => setFunctionLabel(grid, p.measureNumber, p.half, label, mod, free));
    return targets.length;
}

// Types d'accord à proposer en premier quand on choisit la fondamentale rootIndex : ceux déjà présents dans la grille avec cette
// fondamentale (ailleurs qu'à la position `exclude` = { measureNumber, half }, l'accord en cours d'édition). Les plus récemment
// choisis dans l'éditeur (`recent` : [{ rootIndex, chordId }], le plus récent d'abord) passent en tête, puis les autres du plus
// proche de la fin de la grille au plus éloigné. Au plus `limit` identifiants, sans doublon.
function chordSuggestionsForRoot(grid, rootIndex, exclude = null, recent = [], limit = 2) {
    const found = chordPositions(grid)
        .filter(p => p.rootIndex === rootIndex && !(exclude && p.measureNumber === exclude.measureNumber && p.half === exclude.half));
    const present = [];
    for (let i = found.length - 1; i >= 0; i--) if (!present.includes(found[i].chordId)) present.push(found[i].chordId);
    const ordered = [];
    (recent || []).forEach(r => { if (r.rootIndex === rootIndex && present.includes(r.chordId) && !ordered.includes(r.chordId)) ordered.push(r.chordId); });
    present.forEach(id => { if (!ordered.includes(id)) ordered.push(id); });
    return ordered.slice(0, limit);
}

// Mémorise (en tête de `recent`, sans doublon, 60 entrées au plus) un accord choisi dans l'éditeur ; renvoie la nouvelle liste.
function rememberChord(recent, rootIndex, chordId, cap = 60) {
    const rest = (recent || []).filter(r => !(r.rootIndex === rootIndex && r.chordId === chordId));
    return [{ rootIndex, chordId }, ...rest].slice(0, cap);
}

// ===== Signes de reprise =====
// Isole les mesures from..to, applique fn(i0, i1) sur les blocs obtenus, puis refusionne les voisins.
function withIsolatedRange(grid, from, to, fn) {
    const { i0, i1 } = isolateRange(grid, from, to);
    fn(i0, i1);
    mergeAround(grid, i0 - 1, i1 + 1);
}
function toggleRepeatStart(step) { if (step.repeatStart) delete step.repeatStart; else step.repeatStart = true; }
// Fin de reprise : aucune → ×2 → ×3 → ×4 → aucune. Renvoie le nouveau nombre de passages (0 = retirée).
function cycleRepeatEnd(step) {
    const t = step.repeatEnd || 0;
    const nt = t === 0 ? 2 : (t >= 4 ? 0 : t + 1);
    if (nt) step.repeatEnd = nt; else delete step.repeatEnd;
    return nt;
}
// 1re / 2e fin sur les blocs i0..i1 : posée, ou retirée si tous l'avaient déjà.
function toggleVolta(grid, i0, i1, v) {
    let all = true;
    for (let i = i0; i <= i1; i++) if (grid[i].volta !== v) all = false;
    for (let i = i0; i <= i1; i++) { if (all) delete grid[i].volta; else grid[i].volta = v; }
}
function clearRepeats(grid, i0, i1) {
    for (let i = i0; i <= i1; i++) { delete grid[i].repeatStart; delete grid[i].repeatEnd; delete grid[i].volta; }
}
// Depuis le pop-up d'une mesure : kind = 'start' | 'end' | 'v1' | 'v2' | 'straight' | 'swing' (indication Droit / Swing : posée, ou retirée si déjà là).
// Une mesure au milieu d'un bloc est isolée : l'indication s'applique à partir d'elle.
function markMeasure(grid, measureNumber, kind, pass) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    const st = grid[idx];
    if (kind === 'start') toggleRepeatStart(st);
    else if (kind === 'end') cycleRepeatEnd(st);
    else if (kind === 'straight' || kind === 'swing') {
        const tg = markTarget(st, pass);
        if (tg.feel === kind) delete tg.feel; else tg.feel = kind;
        pruneByPass(st);
    }
    else {
        const v = kind === 'v1' ? 1 : 2;
        if (st.volta === v) delete st.volta; else st.volta = v;
    }
    mergeAround(grid, idx - 1, idx + 1);
}

// Indication de tempo posée depuis le pop-up d'une mesure : val = ♩ (30 à 300), 'base' (« a tempo » : re-cliquer la retire)
// ou null (retirée). Une mesure au milieu d'un bloc est isolée : le tempo change à partir d'elle.
// pass : 0 / absent = pour tous les passages, 1 à 4 = seulement pour ce passage de la reprise (byPass).
function setMeasureTempo(grid, measureNumber, val, pass) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    const st = grid[idx];
    const tg = markTarget(st, pass);
    const n = Math.round(Number(val));
    if (val === 'base') { if (tg.tempo === 'base') delete tg.tempo; else tg.tempo = 'base'; }
    else if (val !== null && val !== '' && Number.isFinite(n)) tg.tempo = Math.max(30, Math.min(300, n));
    else delete tg.tempo;
    pruneByPass(st);
    mergeAround(grid, idx - 1, idx + 1);
}

// ===== Signes de renvoi (𝄋, ⊕, To Coda, Fine, D.C. / D.S.) =====
// Chaque signe n'existe qu'une fois dans la grille (comme sur un Real Book) : le poser sur une mesure le retire d'ailleurs.
// kind = 'segno' | 'coda' (début de la mesure), 'toCoda' | 'fine' | 'fermata' (fin de la mesure) : posé, ou retiré s'il y était déjà ;
// kind = 'jump' avec value = 'dc' | 'dcFine' | 'dcCoda' | 'ds' | 'dsFine' | 'dsCoda' | 'dcRep' | 'dsRep' (fin de la mesure) : posé, retiré si identique,
// ou retiré avec value vide. Une mesure au milieu d'un bloc est isolée. Renvoie true si le signe est maintenant posé.
function setNavMark(grid, measureNumber, kind, value) {
    if (!EO_NAV_START.includes(kind) && !EO_NAV_END.includes(kind)) return false;
    const flat = flatMeasureList(grid);
    const m = flat[measureNumber - 1];
    if (!m) return false;
    const st0 = grid[m.stepIndex];
    const atStart = EO_NAV_START.includes(kind);
    const here = atStart ? m.measureInStep === 1 : m.measureInStep === st0.measures;
    const cur = here ? st0[kind] : undefined;
    const want = kind === 'jump' ? (EO_isNavJump(value) && value !== cur ? value : undefined) : (cur ? undefined : true);
    // Un signe posé est retiré d'ailleurs dans la grille (un seul de chaque) ; les blocs touchés sont refusionnés à la fin (par n° de mesure).
    const touched = [];
    let first = 1;
    grid.forEach((st, i) => {
        if (want !== undefined && st[kind] && !(here && i === m.stepIndex)) { delete st[kind]; touched.push(first); }
        first += st.measures;
    });
    let on = false;
    if (want !== undefined || cur) {
        const idx = isolateMeasure(grid, measureNumber);
        if (idx >= 0) {
            if (want === undefined) delete grid[idx][kind]; else grid[idx][kind] = want;
            on = want !== undefined;
            touched.push(measureNumber);
        }
    }
    touched.forEach(n => { const fm = flatMeasureList(grid)[n - 1]; if (fm) mergeAround(grid, fm.stepIndex - 1, fm.stepIndex + 1); });
    return on;
}
// Retire tous les signes de renvoi des mesures from..to.
function clearNavMarks(grid, from, to) {
    withIsolatedRange(grid, from, to, (i0, i1) => { for (let i = i0; i <= i1; i++) deleteNav(grid[i]); });
}
// Signes de renvoi portés par les mesures from..to : { segno, coda (au début de from), toCoda, fine, jump (à la fin de to) }.
function navMarksOf(grid, from, to) {
    const flat = flatMeasureList(grid);
    const a = flat[from - 1], b = flat[to - 1];
    const out = { segno: false, coda: false, toCoda: false, fine: false, jump: '', fermata: false };
    if (!a || !b) return out;
    const sa = grid[a.stepIndex], sb = grid[b.stepIndex];
    if (a.measureInStep === 1) { out.segno = !!sa.segno; out.coda = !!sa.coda; }
    if (b.measureInStep === sb.measures) { out.toCoda = !!sb.toCoda; out.fine = !!sb.fine; out.jump = EO_isNavJump(sb.jump) ? sb.jump : ''; out.fermata = !!sb.fermata; }
    return out;
}
// Où se trouve chaque signe dans la grille : { segno: n° de mesure | 0, coda, toCoda, fine, jump: { measure, kind } | null }.
function navMarksSummary(grid) {
    const out = { segno: 0, coda: 0, toCoda: 0, fine: 0, jump: null, fermata: 0 };
    let first = 1;
    grid.forEach(st => {
        const last = first + st.measures - 1;
        if (st.segno && !out.segno) out.segno = first;
        if (st.coda && !out.coda) out.coda = first;
        if (st.toCoda && !out.toCoda) out.toCoda = last;
        if (st.fine && !out.fine) out.fine = last;
        if (st.fermata && !out.fermata) out.fermata = last;
        if (EO_isNavJump(st.jump) && !out.jump) out.jump = { measure: last, kind: st.jump };
        first = last + 1;
    });
    return out;
}

// ===== Popup « Reprises » (reprises, renvois et jeu) (barre d'édition) =====
// Reprise sur les mesures from..to : times = 2 à 4 pose |: sur la première et :| ×times sur la dernière (les signes déjà posés
// à l'intérieur sont retirés) ; times = 0 retire reprises et 1re / 2e fins de la plage.
function setRepeatRange(grid, from, to, times) {
    withIsolatedRange(grid, from, to, (i0, i1) => {
        for (let i = i0; i <= i1; i++) { delete grid[i].repeatStart; delete grid[i].repeatEnd; }
        if (times >= 2 && times <= 4) { grid[i0].repeatStart = true; grid[i1].repeatEnd = times; }
        else for (let i = i0; i <= i1; i++) delete grid[i].volta;
    });
}

// Indication de jeu (field = 'feel' ou 'tempo') posée sur la mesure measureNumber.
// passCount < 2 : une seule valeur, pour tous les passages (value undefined = retirée).
// passCount ≥ 2 (mesure dans une reprise) : valeur du passage `pass`. fillNeutral (début de reprise) : les autres passages prennent
// la valeur neutre (Swing, a tempo) s'ils n'en ont pas, pour qu'un « 1x Droit » ne déborde pas sur le 2e passage ; au milieu d'une
// reprise, un passage sans valeur garde le jeu en cours. Si tous les passages ont la même valeur, elle est rangée une seule fois.
function setPlayMark(grid, measureNumber, field, pass, value, passCount, fillNeutral = true) {
    if (field !== 'feel' && field !== 'tempo') return;
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    const st = grid[idx];
    const N = passCount >= 2 ? Math.min(4, passCount) : 0;
    const clearAll = () => { delete st[field]; if (st.byPass) Object.values(st.byPass).forEach(o => { if (o) delete o[field]; }); };
    if (!N) {
        clearAll();
        if (value !== undefined) st[field] = value;
    } else {
        const neutral = field === 'feel' ? 'swing' : 'base';
        const vals = [];
        for (let p = 1; p <= N; p++) vals[p] = marksAt(st, p)[field];
        if (pass >= 1 && pass <= N) vals[pass] = value;
        const list = vals.slice(1);
        if (fillNeutral && list.some(x => x !== undefined)) for (let p = 1; p <= N; p++) if (vals[p] === undefined) vals[p] = neutral;
        clearAll();
        if (vals.slice(1).every(x => x === vals[1])) { if (vals[1] !== undefined) st[field] = vals[1]; }
        else for (let p = 1; p <= N; p++) if (vals[p] !== undefined) markTarget(st, p)[field] = vals[p];
    }
    pruneByPass(st);
    mergeAround(grid, idx - 1, idx + 1);
}

// Retire toutes les indications de jeu (croches, tempo, par passage) de la mesure measureNumber.
function clearPlayMarks(grid, measureNumber) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    delete grid[idx].feel; delete grid[idx].tempo; delete grid[idx].byPass;
    mergeAround(grid, idx - 1, idx + 1);
}

// « Revenir au jeu général » sur la mesure measureNumber (celle qui suit un passage) : on = pose Swing (si feel) et a tempo
// (si tempo) ; off = retire ces deux retours s'ils y sont.
function setReturnMarks(grid, measureNumber, on, fields) {
    const idx = isolateMeasure(grid, measureNumber);
    if (idx < 0) return;
    const st = grid[idx];
    if (on) {
        if (fields && fields.feel) st.feel = 'swing';
        if (fields && fields.tempo) st.tempo = 'base';
    } else {
        if (st.feel === 'swing') delete st.feel;
        if (st.tempo === 'base') delete st.tempo;
    }
    mergeAround(grid, idx - 1, idx + 1);
}

// Objet qui reçoit une indication : le bloc lui-même (tous les passages) ou son entrée byPass[pass] (créée au besoin).
function markTarget(st, pass) {
    const p = parseInt(pass, 10);
    if (!(p >= 1 && p <= 4)) return st;
    if (!st.byPass || typeof st.byPass !== 'object') st.byPass = {};
    if (!st.byPass[p]) st.byPass[p] = {};
    return st.byPass[p];
}
// Retire les entrées byPass vides (et byPass s'il n'en reste aucune).
function pruneByPass(st) {
    if (!st.byPass) return;
    Object.keys(st.byPass).forEach(k => { if (!st.byPass[k] || !Object.keys(st.byPass[k]).length) delete st.byPass[k]; });
    if (!Object.keys(st.byPass).length) delete st.byPass;
}

// Grilles générées : un repère de partie à chaque changement de section du style. La lettre seule (« A ») est réservée à une partie qui
// revient avec les mêmes accords, éventuellement raccourcie ; une partie de même famille dont les accords changent est écrite A′, puis A″…,
// et chaque version garde son repère quand elle revient (A A′ B A′).
// Aucun repère si la grille n'a qu'une seule section (une lettre unique n'apporterait rien).
// Pas de repère sur une 2e fin (volta 2) : c'est la fin du 2e passage d'une reprise, déjà annoncée par le repère de la reprise.
// Quand toutes les parties portent la même lettre (variations d'une basse obstinée : chaconne, passacaille, folia…), les
// repères sont numérotés comme des variations : A, A′, A″, A‴ (puis A5, A6…), au lieu d'une suite de « A » identiques.
const AUTO_PART_PRIMES = ['', '\u2032', '\u2033', '\u2034'];
// Accords d'une partie, mesure par mesure (gammes ignorées). Avec une 1re et une 2e fin : une version par fin.
function partContents(grid, from, to) {
    const bars = (keep) => {
        const out = [];
        for (let i = from; i < to; i++) {
            const st = grid[i];
            if (!keep(st)) continue;
            const bass = (x) => (Number.isInteger(x.bassRootIndex) ? x.bassRootIndex : '');
            const key = `${st.rootIndex}:${st.chordId}:${bass(st)}` + (st.split ? `|${st.split.rootIndex}:${st.split.chordId}:${bass(st.split)}` : '');
            for (let q = 0; q < (st.measures || 1); q++) out.push(key);
        }
        return out;
    };
    let ends = 0;
    for (let i = from; i < to; i++) ends = Math.max(ends, grid[i].volta || 0);
    if (!ends) return [bars(() => true)];
    return Array.from({ length: ends }, (_, e) => bars(st => !st.volta || st.volta === e + 1));
}
function assignAutoParts(grid) {
    grid.forEach(st => { delete st.partStart; });
    const marks = [];
    let cur = '';
    grid.forEach((st, i) => {
        if (!st.section) return; // un bloc sans section reste dans la partie en cours
        if (st.section !== cur && !(st.volta >= 2)) {
            const m = /^([A-Z])\d*$/.exec(String(st.section));
            if (m) marks.push({ i, letter: m[1] });
        }
        cur = st.section;
    });
    if (marks.length < 2) return;
    const contents = marks.map((mk, k) => partContents(grid, mk.i, k + 1 < marks.length ? marks[k + 1].i : grid.length));
    const sameStart = (a, b) => { const n = Math.min(a.length, b.length); return n > 0 && a.slice(0, n).join('/') === b.slice(0, n).join('/'); };
    const versions = {};
    const rank = marks.map((mk, k) => {
        const list = versions[mk.letter] = versions[mk.letter] || [];
        let v = list.findIndex(known => known.some(a => contents[k].some(b => sameStart(a, b))));
        if (v < 0) { v = list.length; list.push([]); }
        list[v].push(...contents[k]);
        return v;
    });
    const primed = (letter, v) => (v < AUTO_PART_PRIMES.length ? letter + AUTO_PART_PRIMES[v] : letter + (v + 1));
    const oneLetter = marks.every(mk => mk.letter === marks[0].letter);
    marks.forEach(({ i, letter }, k) => {
        grid[i].partStart = primed(letter, oneLetter ? k : rank[k]);
    });
}

// Accord (et gamme) qui remplace un accord quand la qualité de la tonalité change : celui du même degré dans le nouveau mode,
// à la septième ; si l'accord d'origine était une triade, sa triade (la dominante du degré devient alors une triade majeure).
// target : { c, s } (entrée de la table des degrés à la septième) ; findChordObj(id) → accord du catalogue.
function qualityTargetChord(prevChordId, target, findChordObj) {
    const wasTriad = EO_TRIAD_IDS.includes(prevChordId);
    const chordId = wasTriad ? EO_triadOf(target.c, true) : target.c;
    let scaleId = target.s;
    if (wasTriad && !EO_scaleFits(scaleId, chordId)) {
        const co = findChordObj(chordId);
        if (co && co.scales && co.scales[0]) scaleId = co.scales[0].id;
    }
    return { chordId, scaleId };
}

// Accords diatoniques de la tonalité et du mode en cours : fondamentale + accord + gamme de chaque degré.
// env : { mainKey, mainQuality, findChordObj, styleScaleFor(chordId, rootIndex) → gamme du style ou null, triads? }.
// Avec env.triads, chaque degré est donné en triade (I, ii, iii, IV, V, vi, vii°) au lieu de l'accord de septième.
// env.convention : chiffrage des degrés, 'jazz' (par défaut : par rapport à la gamme majeure, ♭III ♭VI ♭VII en mineur) ou
// 'classic' (par rapport à la gamme du mode, III VI VII en mineur) ; sans effet en majeur.
function diatonicDegrees(env) {
    const T = [
        { off: 0,  c: 'maj7', s: 'ionian' },
        { off: 2,  c: 'm7',   s: 'dorian' },
        { off: 4,  c: 'm7',   s: 'phrygian' },
        { off: 5,  c: 'maj7', s: 'lydian' },
        { off: 7,  c: '7',    s: 'mixolydian' },
        { off: 9,  c: 'm7',   s: 'aeolian' },
        { off: 11, c: 'm7b5', s: 'locrianSharp2' }
    ];
    const ROT = { ionian: 0, dorian: 1, phrygian: 2, lydian: 3, mixolydian: 4, aeolian: 5, locrian: 6 };
    const rot = ROT[env.mainQuality] ?? 0;
    const minorRef = fnMinorRef(env.convention === 'classic' ? 'classic' : 'jazz', env.mainQuality);
    return [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const target = T[(rot + i) % 7];
        const off = (target.off - T[rot].off + 12) % 12;
        const chordId = env.triads ? EO_triadOf(target.c, true) : target.c;
        const lower = target.c === 'm7' || target.c === 'm7b5';
        let label = romanDegByRank(i, off, lower, minorRef);
        if (target.c === 'm7b5') label += env.triads ? '°' : 'ø';
        const co = env.findChordObj(chordId);
        let scaleId = (co && co.scales.some(sc => sc.id === target.s)) ? target.s : (co ? co.scales[0].id : target.s);
        if (env.triads && co && !EO_scaleFits(scaleId, chordId)) scaleId = co.scales[0].id;
        const rootIndex = (env.mainKey + off) % 12;
        scaleId = env.styleScaleFor(chordId, rootIndex) || scaleId; // gamme adaptée au style en cours
        return { label, rootIndex, chordId, scaleId };
    });
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { partLabelOfMeasure, measureItems, isolateMeasure, isolateRange, splitBeforeMeasure, mergeAround, deleteRange,
        deleteMeasureAt, insertItemsAfter, duplicateMeasureAfter, appendCopyOfLast, setMeasureSplit, transposeRange, setFunctionLabel, setMeasureNote, noteCoverage, noteOwnerAt, measureNotes, setMeasureNoteSpan,
        chordPositions, laterChordOccurrences, applyFunctionLabelToLater, chordSuggestionsForRoot, rememberChord,
        withIsolatedRange, setNavMark, clearNavMarks, navMarksOf, navMarksSummary, toggleRepeatStart, cycleRepeatEnd, toggleVolta, clearRepeats, markMeasure, setMeasureTempo, setRepeatRange, setPlayMark, clearPlayMarks, setReturnMarks, assignAutoParts, diatonicDegrees, qualityTargetChord };
}
