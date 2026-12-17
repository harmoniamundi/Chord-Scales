// ui/harmony-paths.js — chemins harmoniques de la grille Jam (bouton à côté de la fonction tonale) : flèches des dominantes vers
// leur résolution, crochets sous les ii–V (mêmes signes que Mapping Tonal Harmony Pro). Sans DOM : harmonyLinks trouve les liens dans les accords, harmonyPathsSvg les dessine
// à partir de positions déjà mesurées par la page (index.html, _drawHarmonyPaths). Testé par ui/harmony-paths.test.js.
const HP_T = (typeof chordInfo !== 'undefined') ? { chordInfo } : require('../theory.js');
const HP_H = (typeof harmonicFunctionLabel !== 'undefined') ? { harmonicFunctionLabel } : require('../grid/harmony.js');

// Liens dessinés en crochet, sous les cases ; les autres sont des flèches, au-dessus.
const HP_BRACKETS = ['iiV', 'iisubV', 'cycle'];

// Rôle lu dans une étiquette de fonction (calculée ou choisie) : 'V' (V, V7/ii, V7 de Gm, D, et les dominantes étendues II7,
// III7, VI7, VII7), 'subV', ou '' (toute autre lecture : l'accord n'est pas présenté comme une dominante).
function dominantRole(label, chosen) {
    const t = String(label || '').trim();
    if (/^subV/.test(t)) return 'subV';
    if (/^V(?![Ii])/.test(t)) return 'V';
    if (chosen && /^(D$|(II|III|VI|VII)(7|\+))/.test(t)) return 'V';
    return '';
}

// Liens « clairs » entre accords voisins, dans l'ordre écrit. flat : mesures de la grille (getFlatMeasureList).
// Renvoie [{ kind, from: { i, half }, to: { i, half } }] (i : indice dans flat) :
//   'V'    dominante qui résout une quinte plus bas (flèche pleine)
//   'subV' substitut de triton qui descend d'un demi-ton (flèche pointillée)
//   'iiV'  mineur ou demi-diminué suivi de sa dominante (crochet), que celle-ci résolve ou non
//   'iisubV' mineur ou demi-diminué suivi d'un substitut de triton, un demi-ton plus bas (crochet pointillé)
//   'cycle'  mineur ou demi-diminué (triade ou septième) suivi d'un autre, une quinte plus bas : iii → vi, vi → ii (crochet à petit rond)
// Un accord répété (ou une dominante suspendue puis résolue sur elle-même) compte pour un seul. Une fonction choisie par
// l'utilisateur l'emporte : un accord noté autrement que comme dominante n'a pas de flèche. Aucun lien entre la 1re et la 2e fin,
// ni après un renvoi (D.C. / D.S.), car ces accords ne s'enchaînent pas.
function harmonyLinks(grid, flat, opts) {
    const { mainKey = 0, mainQuality = 'ionian', effVolta = [] } = opts || {};
    const mod = (n) => ((n % 12) + 12) % 12;
    const units = [];
    flat.forEach((m, i) => {
        const prev = flat[i - 1];
        const pst = prev ? grid[prev.stepIndex] || {} : {};
        const cut = !!prev && prev.stepIndex !== m.stepIndex && (!!pst.jump || (effVolta[prev.stepIndex] === 1 && effVolta[m.stepIndex] === 2));
        [m, m.split].forEach((c, half) => {
            if (!c) return;
            const info = HP_T.chordInfo(c.chordId);
            if (!info) return;
            const sev = info.st.sev;
            const type = (info.fam === 'dom' || info.fam === 'aug') ? 'dom'
                : ((info.fam === 'min' && sev !== 'M7') || info.fam === 'hdim') ? 'ii'
                    : (info.fam === 'maj' && sev === '') ? 'triad' : 'x';
            const pos = { i, half };
            const last = units[units.length - 1];
            const stop = cut && half === 0;
            if (last && !stop && last.root === c.rootIndex && last.type === type && (type !== 'x' || last.id === c.chordId)) { last.last = pos; last.chord = c; return; }
            units.push({ root: c.rootIndex, type, fam: info.fam, id: c.chordId, m7: sev === '' || sev === 'b7', first: pos, last: pos, chord: c, cut: stop });
        });
    });
    const role = (u) => {
        const c = u.chord;
        const lab = HP_H.harmonicFunctionLabel({ rootIndex: c.rootIndex, chordId: c.chordId, fnLabel: c.fnLabel, fnFree: c.fnFree }, flat, u.last.i, u.last.half, null, mainKey, { convention: 'jazz', mainQuality });
        return dominantRole(lab, !!c.fnLabel);
    };
    const out = [];
    units.forEach((u, k) => {
        if (u.type === 'ii') {
            const p = units[k - 1];
            if (p && !u.cut && p.type === 'ii' && p.m7 && u.m7 && mod(u.root - p.root) === 5) out.push({ kind: 'cycle', from: p.last, to: u.first });
            return;
        }
        if (u.type !== 'dom' && u.type !== 'triad') return;
        const r = role(u);
        const next = units[k + 1], prev = units[k - 1];
        let resolves = false;
        if (next && !next.cut && next.fam !== 'dim') {
            const d = mod(next.root - u.root);
            if (d === 5 && r === 'V') resolves = !!out.push({ kind: 'V', from: u.last, to: next.first });
            else if (d === 11 && r === 'subV' && u.type === 'dom') out.push({ kind: 'subV', from: u.last, to: next.first });
        }
        // i–IV7 (vamp dorien, blues mineur) n'est pas un ii–V : sans résolution, la dominante doit au moins se lire comme un V.
        if (u.type === 'dom' && prev && !u.cut && prev.type === 'ii' && mod(u.root - prev.root) === 5 && (resolves || r === 'V')) {
            out.push({ kind: 'iiV', from: prev.last, to: u.first });
        }
        if (u.type === 'dom' && prev && !u.cut && prev.type === 'ii' && mod(u.root - prev.root) === 11 && r === 'subV') {
            out.push({ kind: 'iisubV', from: prev.last, to: u.first });
        }
    });
    return out;
}

// Dessin. rows : [{ left, right, top, bottom }] (bords de la zone des cases de chaque ligne, dans le repère de la ligne) ;
// at(pos) → { row, x, w } : ligne, centre et largeur du nom de l'accord. Renvoie, ligne par ligne, { arrows, brackets } (tracés SVG).
// Un lien qui passe à la ligne est coupé en deux : il sort au bord droit et reprend au bord gauche de la ligne suivante.
function harmonyPathsLayout(links, rows, at) {
    const out = rows.map(() => ({ arrows: [], brackets: [] }));
    const f = (n) => Math.round(n * 10) / 10;
    const HEAD = 5.5;
    // Trait horizontal façon crayon : très légèrement bombé, pour ne pas paraître tiré à la règle.
    const line = (x1, x2, y) => `Q${f((x1 + x2) / 2)} ${f(y + 1.1)} ${f(x2)} ${f(y - 0.3)}`;
    const arrow = (row, x1, y1, x2, y2, lift, dash) => {
        const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - lift;
        const a = Math.atan2(y2 - cy, x2 - cx);
        const h = (s) => `${f(x2 - HEAD * 1.35 * Math.cos(a + s))} ${f(y2 - HEAD * 1.35 * Math.sin(a + s))}`;
        out[row].arrows.push({ tip: { x: f(x2), y: f(y2) }, d: `M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`, head: `M${h(0.55)}L${f(x2)} ${f(y2)}L${h(-0.45)}`, dash });
    };
    links.forEach((l) => {
        const a = at(l.from), b = at(l.to);
        if (!a || !b || !out[a.row] || !out[b.row]) return;
        const A = rows[a.row], B = rows[b.row];
        if (HP_BRACKETS.includes(l.kind)) {
            const ya = A.bottom + 2, yb = B.bottom + 2, H = 5;
            const dash = l.kind === 'iisubV', circled = l.kind === 'cycle';
            // Le crochet à rond s'arrête juste avant l'accord visé, sans patte : un autre crochet part souvent de cet accord (vi–ii–V).
            const xe = circled ? b.x - 6 : b.x;
            const end = circled ? '' : `l0.5 ${-H}`;
            const add = (row, d, circle = null) => out[row].brackets.push({ d, dash, circle });
            // Trait de x1 à x2 ; avec un rond, interrompu au milieu pour le laisser vide.
            const span = (x1, x2, y) => {
                if (!circled || x2 - x1 < 14) return { d: line(x1, x2, y), circle: null };
                const m = (x1 + x2) / 2;
                return { d: `L${f(m - 3.5)} ${f(y + 0.3)}M${f(m + 3.5)} ${f(y + 0.3)}L${f(x2)} ${f(y - 0.3)}`, circle: { x: f(m), y: f(y + 0.3) } };
            };
            const start = `M${f(a.x)} ${f(ya)}l0.5 ${H}`;
            if (a.row === b.row) {
                const s = span(a.x + 0.5, Math.max(xe, a.x + 8), ya + H);
                add(a.row, start + s.d + end, s.circle);
            } else {
                const s = span(a.x + 0.5, A.right, ya + H); // le rond est sur le premier morceau
                add(a.row, start + s.d, s.circle);
                add(b.row, `M${f(B.left)} ${f(yb + H)}${line(B.left, xe, yb + H)}${end}`);
            }
            return;
        }
        const dash = l.kind === 'subV';
        // Départ à droite du nom, arrivée à gauche du nom visé : deux flèches qui se suivent ne se touchent pas.
        const off = (p) => Math.min(p.w * 0.35, 14);
        const x1 = a.x + off(a), x2 = b.x - off(b), y1 = A.top - 2, y2 = B.top - 2;
        if (a.row === b.row) arrow(a.row, x1, y1, Math.max(x2, x1 + 10), y2, Math.min(22, 12 + Math.abs(x2 - x1) * 0.06), dash);
        else {
            arrow(a.row, Math.min(x1, A.right - 16), y1, A.right, y1 - 7, 4, dash);
            arrow(b.row, B.left, y2 - 7, Math.max(x2, B.left + 16), y2, 4, dash);
        }
    });
    return out;
}

// SVG d'une ligne de la grille ('' si rien à dessiner).
function harmonyPathsSvg(row) {
    if (!row || (!row.arrows.length && !row.brackets.length)) return '';
    return row.arrows.map(a => `<path d="${a.d}"${a.dash ? ' stroke-dasharray="5 4"' : ''}/><path d="${a.head}"/>`).join('')
        + row.brackets.map(b => `<path d="${b.d}"${b.dash ? ' stroke-dasharray="5 4"' : ''}/>${b.circle ? `<circle cx="${b.circle.x}" cy="${b.circle.y}" r="3"/>` : ''}`).join('');
}

// Version imprimée (export PDF). cellRows : lignes de cases [{ rs, re, split }] (barre de reprise à gauche / à droite ; split : 0,
// 2 ou 3 = deux accords, à parts égales ou 2/3 – 1/3), dans l'ordre de la grille. La largeur du papier étant inconnue, les positions
// sont calculées pour une ligne de PW unités puis étirées à la largeur réelle ; les pointes et les ronds, posés en pourcentage, ne se
// déforment pas. Renvoie, par ligne, { top, bottom } : le HTML des flèches (au-dessus) et des crochets (dessous), ou ''.
function harmonyPrintHtml(links, cellRows) {
    const PW = 680, GAP = 11.3, TOP = 24, BOT = 14;
    const CW = (PW - 3 * GAP) / 4;
    const where = [];
    cellRows.forEach((cells, row) => cells.forEach((c, col) => where.push({ row, col, c })));
    const at = (pos) => {
        const w = where[pos.i];
        if (!w) return null;
        const left = w.col * (CW + GAP) + (w.c.rs ? 23 : 5), right = w.col * (CW + GAP) + CW - (w.c.re ? 23 : 5);
        const cut = w.c.split === 3 ? 2 / 3 : 1 / 2;
        const k = w.c.split ? (pos.half ? (1 + cut) / 2 : cut / 2) : 1 / 2;
        return { row: w.row, x: left + (right - left) * k, w: w.c.split ? 28 : 40 };
    };
    const rows = cellRows.map((cells) => ({ left: 0, right: Math.max(1, cells.length) * (CW + GAP) - GAP, top: TOP, bottom: 0 }));
    const fixed = (x, y, inner) => `<svg x="${Math.round(x / PW * 1e4) / 100}%" y="${y}" width="1" height="1" overflow="visible">${inner}</svg>`;
    const box = (cls, height, curves, marks) => `<svg class="jam-print-paths ${cls}" width="100%" height="${height}" aria-hidden="true"><svg width="100%" height="${height}" viewBox="0 0 ${PW} ${height}" preserveAspectRatio="none" overflow="visible">${curves}</svg>${marks}</svg>`;
    return harmonyPathsLayout(links, rows, at).map((r) => ({
        top: r.arrows.length ? box('is-top', TOP,
            r.arrows.map(a => `<path d="${a.d}"${a.dash ? ' stroke-dasharray="5 4"' : ''}/>`).join(''),
            r.arrows.map(a => fixed(a.tip.x, a.tip.y, `<path transform="translate(${-a.tip.x} ${-a.tip.y})" d="${a.head}"/>`)).join('')) : '',
        bottom: r.brackets.length ? box('is-bottom', BOT,
            r.brackets.map(b => `<path d="${b.d}"${b.dash ? ' stroke-dasharray="5 4"' : ''}/>`).join(''),
            r.brackets.filter(b => b.circle).map(b => fixed(b.circle.x, b.circle.y, '<circle r="3"/>')).join('')) : ''
    }));
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { HP_BRACKETS, dominantRole, harmonyLinks, harmonyPathsLayout, harmonyPathsSvg, harmonyPrintHtml };
}
