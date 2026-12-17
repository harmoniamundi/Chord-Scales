// grid/grid-format.js — format des grilles sauvegardées et importées (.json) : lecture sécurisée d'un fichier venant
// de l'extérieur. Fonctions pures, sans DOM : tout ce qui n'est pas valide est écarté ou ramené à une valeur sûre.
// Chargé par index.html via <script src="grid/grid-format.js"> (après theory.js) et testé par grid/grid-format.test.js.

// Sous Node, la théorie se charge ; en navigateur ce sont des globaux (theory.js).
const GF_THEORY = (typeof scalesDb !== 'undefined')
    ? { scalesDb, lookupChord, isValidSpell }
    : require('../theory.js');
// Portées éditables des annotations (ui/staff-notes.js) : une portée n'est gardée que si son texte est valide.
const GF_STAFF = (typeof parseStaff !== 'undefined')
    ? { parseStaff, formatStaff, parseStaffPos, formatStaffPos, parseBlockAt, formatBlockAt, parseBlockBorder, parseFrameBox, formatFrameBox }
    : require('../ui/staff-notes.js');
// Blocs d'accords jouables (ui/chord-notes.js) : même principe, le texte « data-chords » est relu et réécrit sous sa forme canonique.
const GF_CHORDS = (typeof chordsCanon !== 'undefined') ? { chordsCanon } : require('../ui/chord-notes.js');
// Cadres de dessin libre (ui/draw-notes.js) : « data-draw » est relu (traits compris) et réécrit sous sa forme canonique.
const GF_DRAW = (typeof drawCanon !== 'undefined') ? { drawCanon } : require('../ui/draw-notes.js');
const GF_BAND = (typeof bandSanitizeInstruments !== 'undefined') ? { bandSanitizeInstruments, BAND_FORMATIONS, bandAllGrooves } : require('../band/band-catalog.js');

// Repères de partie proposés par le menu « Partie » ; les lettres A–Z restent acceptées (anciennes grilles, parties auto)
const PART_LABELS = ['in', 'A', 'B', 'C', 'D', 'E', 'F', 'G', "A'", "B'", "C'", "D'", "E'", "F'", "G'", 'out'];
// Nom libre (« Couplet », « Refrain », « Pont », « Sebene »…) : 1 à PART_FREE_MAX caractères, espaces resserrés, sans caractère de
// contrôle. cleanPartLabel met une saisie au propre ('' si rien ne reste) ; isPartLabel accepte un repère proposé, une lettre A-Z
// (anciennes grilles) ou un nom libre déjà propre.
const PART_FREE_MAX = 24;
function cleanPartLabel(v) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, PART_FREE_MAX).trim();
}
const isPartLabel = (v) => typeof v === 'string' && (PART_LABELS.includes(v) || /^[A-Z]$/.test(v) || (v.length > 0 && cleanPartLabel(v) === v));

// Étiquette de fonction tonale. cleanFnLabel : texte enregistré sans caractère de contrôle ni balise (il est affiché dans du HTML).
// cleanFreeFn : étiquette écrite librement par l'utilisateur (champ `fnFree`), FN_FREE_MAX caractères au plus ; « b » et « # »
// placés devant un degré ou un chiffre deviennent ♭ et ♯ (bVI → ♭VI, V7b9 → V7♭9), mais pas dans un nom de note (Bb, F#m).
const FN_LABEL_MAX = 24;
const FN_FREE_MAX = 12;
function cleanFnLabel(v, max = FN_LABEL_MAX) {
    if (typeof v !== 'string') return '';
    return v.replace(/[\u0000-\u001f\u007f<>&]/g, '').slice(0, max);
}
function freeFnGlyphs(v) {
    return String(v).replace(/(^|[^A-Za-zÀ-ÿ])([b#])(?=[IViv\d])/g, (m, pre, acc) => pre + (acc === 'b' ? '♭' : '♯'));
}
function cleanFreeFn(v) {
    return cleanFnLabel(freeFnGlyphs(cleanFnLabel(v, 200)).replace(/\s+/g, ' ').trim(), FN_FREE_MAX).trim();
}

// Rythmes imposés valables dans un fichier importé : tous ceux du catalogue des orchestres (band/band-catalog.js).
const IMPORT_GROOVES = GF_BAND.bandAllGrooves();

// Densité de notes par orchestre (curseur « Densité » du pop-up Orchestre, 0 à 1) et valeur par défaut :
// Guitare 60 % (un peu plus fourni que l'écriture d'origine, vers 35 %) ; autres orchestres 50 % = l'écriture d'origine.
const BAND_DENSITY_DEFAULTS = { guitar: 0.6, classic: 0.5, piazzolla: 0.5, balkan: 0.5, cumbia: 0.5, brass: 0.5, manouche: 0.5, mexico: 0.5 };

// Annotations libres (onglet « Annotations » du mode Jam) : une par mesure (jusqu'à 2000 signes de texte) et une pour toute la grille (40000).
// Le texte est mis en forme (gras, taille, couleur…) : il est gardé sous forme de HTML RESTREINT, nettoyé par sanitizeNoteHtml.
const MEASURE_NOTE_MAX = 2000;
const GRID_NOTE_MAX = 40000;
const MEASURE_NOTE_SPAN_MAX = 64;   // une annotation de mesure peut rester affichée sur 64 mesures au plus (`noteSpan` du bloc)
const NOTE_MAX_STAVES = 50; // portées éditables par annotation
const NOTE_MAX_FRAMES = 50; // cadres de texte par annotation (le texte d'un cadre compte dans la limite de l'annotation ; pas de cadre dans un cadre, ni de portée)
const NOTE_MAX_CHORDS = 50; // blocs d'accords jouables par annotation (jusqu'à 16 accords chacun)
const NOTE_MAX_DRAWS = 50;  // cadres de dessin libre par annotation (leurs traits ne comptent pas dans la limite du texte)
const NOTE_MAX_ELEMENTS = 2000; // éléments HTML par annotation (un bloc en compte un ; chaque mise en forme ou ligne d'un cadre de texte aussi)

// Polices proposées par la barre de mise en forme (nom de la première famille en minuscules → valeur CSS enregistrée).
// Ce sont des polices du système, plus la police « Real Book » (Kalam) fournie avec l'appli : aucune autre n'est acceptée.
// La liste doit rester identique à ANNOT_FONT_CHOICES (ui/annot-bar.js) : un test le vérifie.
const NOTE_FONTS = {
    'system-ui': "system-ui,-apple-system,'Segoe UI',sans-serif",
    arial: 'Arial,Helvetica,sans-serif',
    verdana: 'Verdana,Geneva,sans-serif',
    'trebuchet ms': "'Trebuchet MS',sans-serif",
    'gill sans': "'Gill Sans','Gill Sans MT',Calibri,sans-serif",
    futura: "Futura,'Century Gothic','Trebuchet MS',sans-serif",
    georgia: 'Georgia,serif',
    'times new roman': "'Times New Roman',Times,serif",
    'palatino linotype': "'Palatino Linotype',Palatino,'Book Antiqua',serif",
    baskerville: "Baskerville,'Baskerville Old Face',Georgia,serif",
    'courier new': "'Courier New',Courier,monospace",
    menlo: "Menlo,Monaco,Consolas,'DejaVu Sans Mono',monospace",
    impact: "Impact,'Arial Narrow',sans-serif",
    'marker felt': "'Marker Felt','Segoe Print','Comic Sans MS',cursive",
    'bradley hand': "'Bradley Hand','Segoe Script','Comic Sans MS',cursive",
    'snell roundhand': "'Snell Roundhand','Brush Script MT','Lucida Handwriting',cursive",
    kalam: 'Kalam,cursive'
};

// Éléments acceptés (les autres sont retirés, leur texte est gardé) et ce qu'ils deviennent.
const NOTE_TAGS = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's', span: 'span', font: 'span',
    div: 'div', p: 'div', br: 'br', ul: 'ul', ol: 'ol', li: 'li' };
// Tailles écrites en mots (produites par certains navigateurs) et tailles 1 à 7 de l'ancienne balise <font>, en pixels.
const NOTE_FONT_WORDS = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32, 'xxx-large': 48 };
const NOTE_FONT_SIZES = [10, 13, 16, 18, 24, 32, 48];

function decodeNoteEntities(t) {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return t.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
        if (name) return Object.prototype.hasOwnProperty.call(named, name.toLowerCase()) ? named[name.toLowerCase()] : all;
        const cp = dec ? parseInt(dec, 10) : parseInt(hex, 16);
        const ok = cp === 9 || cp === 10 || (cp >= 32 && cp <= 0x10FFFF && !(cp >= 0xD800 && cp <= 0xDFFF) && !(cp >= 0x7F && cp <= 0x9F));
        return ok ? String.fromCodePoint(cp) : all;
    });
}

// Couleur CSS : #rgb, #rrggbb ou rgb()/rgba() opaque → « #rrggbb » ; sinon null.
function noteColor(v) {
    v = String(v || '').trim().toLowerCase();
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
    if (m) return '#' + (m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1]);
    m = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(v);
    if (!m) return null;
    const alpha = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    if (alpha !== 1) return null;
    const c = [m[1], m[2], m[3]].map(Number);
    if (c.some(n => n > 255)) return null;
    return '#' + c.map(n => n.toString(16).padStart(2, '0')).join('');
}

// Style CSS réduit à ce que propose la barre de mise en forme (couleur, surlignage, taille, gras, italique, souligné, barré, alignement).
function noteStyle(styleText) {
    const got = new Map();
    String(styleText || '').split(';').forEach(decl => {
        const i = decl.indexOf(':');
        if (i < 0) return;
        const prop = decl.slice(0, i).trim().toLowerCase();
        const val = decl.slice(i + 1).trim().toLowerCase();
        if (prop === 'color') { const c = noteColor(val); if (c) got.set('color', c); }
        else if (prop === 'background-color' || prop === 'background') {
            if (val === 'transparent') got.set('background-color', 'transparent');
            else { const c = noteColor(val); if (c) got.set('background-color', c); }
        } else if (prop === 'font-size') {
            let px = null;
            const m = /^(\d{1,3}(?:\.\d+)?)px$/.exec(val);
            if (m) px = Math.round(parseFloat(m[1])); else if (NOTE_FONT_WORDS[val]) px = NOTE_FONT_WORDS[val];
            if (px) got.set('font-size', Math.max(8, Math.min(96, px)) + 'px');
        } else if (prop === 'font-family') {
            const first = val.split(',')[0].trim().replace(/^["']|["']$/g, '').trim();
            if (Object.prototype.hasOwnProperty.call(NOTE_FONTS, first)) got.set('font-family', NOTE_FONTS[first]);
        } else if (prop === 'font-weight') {
            if (/^(bold|bolder|[6-9]00)$/.test(val)) got.set('font-weight', 'bold'); else if (/^(normal|lighter|[1-5]00)$/.test(val)) got.set('font-weight', 'normal');
        } else if (prop === 'font-style') {
            if (val === 'italic' || val === 'oblique') got.set('font-style', 'italic'); else if (val === 'normal') got.set('font-style', 'normal');
        } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
            const t = val.split(/\s+/);
            const parts = ['underline', 'line-through'].filter(k => t.includes(k));
            if (parts.length) got.set('text-decoration', parts.join(' ')); else if (t.includes('none')) got.set('text-decoration', 'none');
        } else if (prop === 'text-align') {
            if (/^(left|center|right|justify)$/.test(val)) got.set('text-align', val);
        }
    });
    return [...got].map(([k, v]) => `${k}:${v}`).join(';');
}

// Nettoie une annotation mise en forme : on ne garde que les éléments et styles ci-dessus, tout le texte est échappé
// (rien de ce qui vient d'un fichier importé ne peut exécuter de code). Le texte est limité à maxText signes.
// Renvoie '' si l'annotation ne contient aucun texte visible. Un texte simple (anciennes annotations) reste tel quel.
function sanitizeNoteHtml(raw, maxText = MEASURE_NOTE_MAX) {
    if (typeof raw !== 'string' || !raw) return '';
    const src = raw.replace(/\r\n?/g, '\n').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    let out = '', pos = 0, left = maxText, count = 0, hasText = false, m, skip = 0, staves = 0, frames = 0, chordBlocks = 0, drawBlocks = 0;
    const stack = [];
    const addText = (chunk) => {
        if (!chunk || left <= 0) return;
        let t = decodeNoteEntities(chunk);
        if (t.length > left) t = t.slice(0, left);
        left -= t.length;
        if (/[^\s ]/.test(t)) hasText = true;
        out += t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    };
    // Place d'un bloc : « data-at » (place sur le canevas de la zone) ou, pour une annotation écrite avant les canevas, l'ancien décalage « data-pos »
    // (relatif à la place dans le texte : le navigateur s'en sert une fois pour reconstruire la mise en page, voir index.html, _annotMigrate) ;
    // « data-border="0" » = cadre caché.
    const blockPlace = (a) => {
        const at = GF_STAFF.formatBlockAt(GF_STAFF.parseBlockAt(a['data-at'] || ''));
        const pos = at ? '' : GF_STAFF.formatStaffPos(GF_STAFF.parseStaffPos(a['data-pos'] || ''));
        const hidden = a['data-border'] !== undefined && !GF_STAFF.parseBlockBorder(a['data-border']);
        return (at ? ` data-at="${at}"` : (pos ? ` data-pos="${pos}"` : '')) + (hidden ? ' data-border="0"' : '');
    };
    const readAttrs = (raw) => {
        const attrs = {};
        raw.replace(/([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g, (all, k, a, b, c) => { attrs[k.toLowerCase()] = decodeNoteEntities(a !== undefined ? a : (b !== undefined ? b : c)); return all; });
        return attrs;
    };
    while ((m = re.exec(src))) {
        if (!skip) addText(src.slice(pos, m.index));
        pos = re.lastIndex;
        const closing = m[1] === '/';
        const name = m[2].toLowerCase();
        // Contenu d'une portée (dessin, boutons…) : jeté, la portée est reconstruite à partir de son seul texte « data-staff ».
        if (skip) { if (name === 'div') skip += closing ? -1 : 1; continue; }
        if (!closing && name === 'div' && /\bdata-staff\s*=/i.test(m[3])) {
            skip = 1;
            const sa = readAttrs(m[3]);
            const text = GF_STAFF.parseStaff(sa['data-staff'] || '');
            if (text && staves < NOTE_MAX_STAVES && count < NOTE_MAX_ELEMENTS && !stack.some(e => e.kind === 'frame')) {
                out += `<div class="annot-staff" data-staff="${GF_STAFF.formatStaff(text)}"${blockPlace(sa)}></div>`;
                staves++; count++; hasText = true;
            }
            continue;
        }
        // Cadre de dessin : reconstruit à partir de son seul texte « data-draw » (taille et traits).
        if (!closing && name === 'div' && /\bdata-draw\s*=/i.test(m[3])) {
            skip = 1;
            const da = readAttrs(m[3]);
            const text = GF_DRAW.drawCanon(da['data-draw'] || '');
            if (text && drawBlocks < NOTE_MAX_DRAWS && count < NOTE_MAX_ELEMENTS && !stack.some(e => e.kind === 'frame')) {
                out += `<div class="annot-draw" data-draw="${text}"${blockPlace(da)}></div>`;
                drawBlocks++; count++; hasText = true;
            }
            continue;
        }
        // Bloc d'accords : reconstruit à partir de son seul texte « data-chords » (accords, durées, lecture).
        if (!closing && name === 'div' && /\bdata-chords\s*=/i.test(m[3])) {
            skip = 1;
            const ca = readAttrs(m[3]);
            const text = GF_CHORDS.chordsCanon(ca['data-chords'] || '');
            if (text && chordBlocks < NOTE_MAX_CHORDS && count < NOTE_MAX_ELEMENTS && !stack.some(e => e.kind === 'frame')) {
                out += `<div class="annot-chords" data-chords="${text}"${blockPlace(ca)}></div>`;
                chordBlocks++; count++; hasText = true;
            }
            continue;
        }
        // Cadre de texte : un <div data-frame="…"> dont le contenu (texte mis en forme) est nettoyé comme le reste. Un cadre invalide, ou placé
        // dans un autre cadre, devient un simple bloc de texte.
        if (!closing && name === 'div' && /\bdata-frame\s*=/i.test(m[3]) && frames < NOTE_MAX_FRAMES && count < NOTE_MAX_ELEMENTS && stack.length < 16 && !stack.some(e => e.kind === 'frame')) {
            const fa = readAttrs(m[3]);
            const box = GF_STAFF.parseFrameBox(fa['data-frame'] || '');
            if (box) {
                out += `<div class="annot-frame" data-frame="${GF_STAFF.formatFrameBox(box)}"${blockPlace(fa)}>`;
                stack.push({ kind: 'frame', emitted: true });
                frames++; count++; hasText = true;
                continue;
            }
        }
        const kind = NOTE_TAGS[name];
        if (!kind) continue;
        if (kind === 'br') { if (!closing && count < NOTE_MAX_ELEMENTS) { out += '<br>'; count++; } continue; }
        if (closing) {
            let k = stack.length - 1;
            while (k >= 0 && stack[k].kind !== kind && !(kind === 'div' && stack[k].kind === 'frame')) k--; // un </div> ferme aussi un cadre
            if (k < 0) continue;
            while (stack.length > k) { const e = stack.pop(); if (e.emitted) out += `</${e.kind === 'frame' ? 'div' : e.kind}>`; }
            continue;
        }
        let style = '';
        if (kind !== 'b' && kind !== 'i' && kind !== 'u' && kind !== 's') {
            const attrs = readAttrs(m[3]);
            let css = attrs.style || '';
            if (name === 'font') {
                if (attrs.color) css += `;color:${attrs.color}`;
                if (attrs.face) css += `;font-family:${String(attrs.face).replace(/;/g, '')}`;
                const sz = parseInt(attrs.size, 10);
                if (sz >= 1 && sz <= 7) css += `;font-size:${NOTE_FONT_SIZES[sz - 1]}px`;
            }
            style = noteStyle(css);
        }
        const emit = count < NOTE_MAX_ELEMENTS && stack.length < 16 && (kind !== 'span' || !!style);
        if (emit) { out += `<${kind}${style ? ` style="${style}"` : ''}>`; count++; }
        stack.push({ kind, emitted: emit });
    }
    if (!skip) addText(src.slice(pos));
    while (stack.length) { const e = stack.pop(); if (e.emitted) out += `</${e.kind === 'frame' ? 'div' : e.kind}>`; }
    if (!hasText) return '';
    // éléments vides, retours à la ligne et espaces de fin (le navigateur en laisse toujours un en fin de champ)
    let prev;
    do {
        prev = out;
        out = out.replace(/<(span|b|i|u|s|div|li)(?: style="[^"]*")?><\/\1>/g, '')
            .replace(/<div(?: style="[^"]*")?>(?:<br>|\s| )*<\/div>$/, '')
            .replace(/(?:<br>|\s| )+$/, '');
    } while (out !== prev);
    return out;
}

// Mesures « aksak » (boiteuses) des Balkans : la mesure se compte en temps inégaux, de 2 ou 3 croches (groups).
//   groups      croches de chaque temps (un temps = un groupe : le métronome et le compteur suivent ces temps inégaux)
//   split       temps où une mesure à deux accords change d'accord
//   proxy       temps « réguliers » prêtés aux orchestres écrits en pulsations égales (tous sauf Balkans) : leur mesure de
//               proxy.length temps est étirée sur ces durées (en croches), voir stretchPlanToGroups (band/band-helpers.js)
//   proxySplit  même coupure, comptée dans le proxy
// Le BPM compte le temps court (2 croches = une noire) : une croche dure 30 / BPM secondes, un temps de 3 croches 1,5 noire.
const AKSAK_METERS = {
    '5/8':  { groups: [2, 3],          split: 1, proxy: [2, 3],    proxySplit: 1, label: '5/8 (2+3)' },
    '7/8':  { groups: [3, 2, 2],       split: 1, proxy: [3, 2, 2], proxySplit: 1, label: '7/8 (3+2+2)' },
    '7/8b': { groups: [2, 2, 3],       split: 2, proxy: [2, 2, 3], proxySplit: 2, label: '7/8 (2+2+3)' },
    '11/8': { groups: [2, 2, 3, 2, 2], split: 2, proxy: [4, 3, 4], proxySplit: 1, label: '11/8 (2+2+3+2+2)' }
};
function aksakInfo(key) {
    return (typeof key === 'string' && Object.prototype.hasOwnProperty.call(AKSAK_METERS, key)) ? AKSAK_METERS[key] : null;
}

// Lit une signature (nombre 2, 3, 4 des anciennes versions, ou texte « 6/8 », « 7/8 »…).
// groups : croches de chaque temps pour une mesure aksak (5/8, 7/8, 11/8), sinon null.
function parseMeter(val) {
    const k = String(val === undefined || val === null ? '' : val).trim();
    const key = ({ '2': '2/4', '3': '3/4', '4': '4/4' })[k] || k;
    const ak = aksakInfo(key);
    if (ak) return { key, bpb: ak.groups.length, ternary: false, groups: ak.groups.slice() };
    const table = { '2/4': [2, false], '3/4': [3, false], '4/4': [4, false], '6/8': [2, true], '9/8': [3, true], '12/8': [4, true] };
    const t = table[key] || table['4/4'];
    return { key: table[key] ? key : '4/4', bpb: t[0], ternary: t[1], groups: null };
}

// Une entrée sauvegardée est { grid, settings } ; les anciennes sauvegardes
// (simple tableau d'accords) restent lisibles, sans paramètres.
function unpackSavedEntry(entry) {
    if (Array.isArray(entry)) return { grid: entry, settings: null };
    if (entry && Array.isArray(entry.grid)) return { grid: entry.grid, settings: entry.settings || null };
    return null;
}

// Nombre maximal de blocs (cases) d'une grille importée ou relue depuis les sauvegardes. L'éditeur n'impose aucune limite :
// celle-ci ne sert qu'à écarter un fichier aberrant (elle valait 64, ce qui refusait les morceaux écrits en entier).
const GRID_MAX_BLOCKS = 512;

function sanitizeImportedGrid(raw) {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > GRID_MAX_BLOCKS) return null;
    const knownChord = (id) => !!GF_THEORY.lookupChord(id);
    const clean = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') return null;
        const rootIndex = Number(item.rootIndex);
        const measures = Number(item.measures);
        if (!Number.isInteger(rootIndex) || rootIndex < 0 || rootIndex > 11) return null;
        if (!Number.isInteger(measures) || measures < 1 || measures > 16) return null;
        if (typeof item.chordId !== 'string' || !knownChord(item.chordId)) return null;
        let scaleId = item.scaleId;
        if (typeof scaleId !== 'string' || !GF_THEORY.scalesDb[scaleId]) {
            scaleId = GF_THEORY.lookupChord(item.chordId).scales[0].id;
        }
        const step = { rootIndex, chordId: item.chordId, measures, scaleId };
        const putFn = (from, to) => {
            const lab = from.fnFree === true ? cleanFreeFn(from.fnLabel) : cleanFnLabel(from.fnLabel);
            if (lab) { to.fnLabel = lab; if (from.fnFree === true) to.fnFree = true; }
        };
        const modKeyOf = (v) => (v && typeof v === 'object' && Number.isInteger(v.root) && v.root >= 0 && v.root <= 11) ? { root: v.root, minor: v.minor === true } : null;
        const bassOf = (v) => { const b = Number(v); return (v !== null && v !== undefined && Number.isInteger(b) && b >= 0 && b <= 11) ? b : null; };
        if (bassOf(item.bassRootIndex) !== null) step.bassRootIndex = bassOf(item.bassRootIndex);
        if (measures === 1 && item.split && typeof item.split === 'object') {
            const sr = Number(item.split.rootIndex);
            if (!Number.isInteger(sr) || sr < 0 || sr > 11 || typeof item.split.chordId !== 'string' || !knownChord(item.split.chordId)) return null;
            let ss = item.split.scaleId;
            if (typeof ss !== 'string' || !GF_THEORY.scalesDb[ss]) ss = GF_THEORY.lookupChord(item.split.chordId).scales[0].id;
            step.split = { rootIndex: sr, chordId: item.split.chordId, scaleId: ss };
            if (bassOf(item.split.bassRootIndex) !== null) step.split.bassRootIndex = bassOf(item.split.bassRootIndex);
            putFn(item.split, step.split);
            const smk = modKeyOf(item.split.modKey);
            if (smk) step.split.modKey = smk;
        }
        ['section', 'phrase', 'harmonicFunction'].forEach(k => {
            if (typeof item[k] === 'string') step[k] = item[k].slice(0, 80);
        });
        putFn(item, step);
        if (typeof item.note === 'string') { const nt = sanitizeNoteHtml(item.note, MEASURE_NOTE_MAX); if (nt) step.note = nt; }
        // Durée de l'annotation en mesures (à partir de celle du bloc) : seulement avec un texte, et seulement si elle dépasse le bloc.
        const nspan = Number(item.noteSpan);
        if (step.note && Number.isInteger(nspan) && nspan > measures && nspan <= MEASURE_NOTE_SPAN_MAX) step.noteSpan = nspan;
        const mk0 = modKeyOf(item.modKey);
        if (mk0) step.modKey = mk0;
        // Signes de reprise : début, fin (nombre de passages) et 1re / 2e fin
        if (item.repeatStart === true) step.repeatStart = true;
        { const pl = cleanPartLabel(item.partStart); if (pl) step.partStart = pl; } // repère de partie (in, A–G, A'–G', out, ou nom libre de 24 caractères au plus)
        const re = Number(item.repeatEnd);
        if (Number.isInteger(re) && re >= 2 && re <= 4) step.repeatEnd = re;
        const vo = Number(item.volta);
        if (vo === 1 || vo === 2) step.volta = vo;
        // Signes de renvoi (Real Book) : 𝄋 et ⊕ au début du bloc, To Coda, Fine et D.C. / D.S. à la fin
        ['segno', 'coda', 'toCoda', 'fine', 'fermata'].forEach(k => { if (item[k] === true) step[k] = true; });
        if (['dc', 'dcFine', 'dcCoda', 'ds', 'dsFine', 'dsCoda', 'dcRep', 'dsRep'].includes(item.jump)) step.jump = item.jump;
        // Indication de jeu des croches à partir de ce bloc : « Droit » ou retour au « Swing » général
        if (item.feel === 'straight' || item.feel === 'swing') step.feel = item.feel;
        // Indication de tempo à partir de ce bloc : ♩ = 30 à 300, ou « a tempo » (retour au tempo général)
        if (item.tempo === 'base' || (Number.isInteger(item.tempo) && item.tempo >= 30 && item.tempo <= 300)) step.tempo = item.tempo;
        // Indications propres à un passage de la reprise (1 à 4) : { feel?, tempo? } avec les mêmes valeurs
        if (item.byPass && typeof item.byPass === 'object' && !Array.isArray(item.byPass)) {
            const bp = {};
            for (let n = 1; n <= 4; n++) {
                const src = item.byPass[n];
                if (!src || typeof src !== 'object') continue;
                const o = {};
                if (src.feel === 'straight' || src.feel === 'swing') o.feel = src.feel;
                if (src.tempo === 'base' || (Number.isInteger(src.tempo) && src.tempo >= 30 && src.tempo <= 300)) o.tempo = src.tempo;
                if (Object.keys(o).length) bp[n] = o;
            }
            if (Object.keys(bp).length) step.byPass = bp;
        }
        clean.push(step);
    }
    return clean;
}

// Lit les paramètres de jam d'un fichier importé (tonalité, qualité, chiffrage des degrés, bpm, orchestration).
// Seuls les champs valides sont conservés ; les autres sont ignorés.
function sanitizeImportedSettings(data) {
    const out = {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
    const key = Number(data.key);
    if (Number.isInteger(key) && key >= 0 && key <= 11) out.key = key;
    const qualities = ['ionian', 'aeolian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian'];
    if (typeof data.quality === 'string' && qualities.includes(data.quality)) out.quality = data.quality;
    if (GF_THEORY.isValidSpell(data.spell)) out.spell = data.spell;
    if (data.fnConvention === 'jazz' || data.fnConvention === 'classic') out.fnConvention = data.fnConvention; // chiffrage des degrés choisi à la main ; absent = classique (défaut)
    if (typeof data.notes === 'string') { const nt = sanitizeNoteHtml(data.notes, GRID_NOTE_MAX); if (nt) out.notes = nt; } // annotation générale de la grille
    const bpm = Number(data.bpm);
    if (Number.isFinite(bpm)) out.bpm = Math.max(50, Math.min(220, Math.round(bpm)));
    if (data.timeSignature !== undefined && data.timeSignature !== null) {
        const mt = parseMeter(data.timeSignature);
        const raw = String(data.timeSignature).trim();
        // valeur reconnue seulement (sinon : ignorée, donc 4/4)
        if (mt.key === raw || ({ '2': '2/4', '3': '3/4', '4': '4/4' })[raw] === mt.key) out.timeSignature = mt.key;
    }
    const o = data.orchestration;
    if (o && typeof o === 'object') {
        const orch = {};
        if (typeof o.style === 'string' && Object.prototype.hasOwnProperty.call(GF_BAND.BAND_FORMATIONS, o.style)) orch.style = o.style;   // formations du catalogue (band/band-catalog.js)
        // anciens fichiers : le mode « Arpèges » est devenu le style « Classique »
        if (o.mode === 'arpeges') orch.style = 'classic';
        if (IMPORT_GROOVES.includes(o.groove)) orch.groove = o.groove; // rythme imposé par le style
        // anciens fichiers : Brasil + rythme « afro » désignait en fait le son Cuba
        if (orch.style === 'latin' && orch.groove === 'afro') orch.style = 'cuba';
        if (o.volumes && typeof o.volumes === 'object') {
            orch.volumes = {};
            ['piano', 'bass', 'drums', 'bandoneon', 'violin', 'guitar', 'rguitar', 'organ', 'strings'].forEach(k => {
                const v = Number(o.volumes[k]);
                if (o.volumes[k] !== null && o.volumes[k] !== undefined && Number.isFinite(v)) orch.volumes[k] = Math.max(0, Math.min(1, v));
            });
        }
        const rev = Number(o.reverb);
        if (o.reverb !== null && o.reverb !== undefined && Number.isFinite(rev)) orch.reverb = Math.max(0, Math.min(1, rev));
        // densités par orchestre ; les anciens fichiers n'avaient que « guitarDensity »
        const dens = {};
        const src = (o.densities && typeof o.densities === 'object') ? o.densities : {};
        Object.keys(BAND_DENSITY_DEFAULTS).forEach(k => {
            const raw = (src[k] !== undefined) ? src[k] : (k === 'guitar' ? o.guitarDensity : undefined);
            const v = Number(raw);
            if (raw !== null && raw !== undefined && raw !== '' && Number.isFinite(v)) dens[k] = Math.max(0, Math.min(1, v));
        });
        if (Object.keys(dens).length) orch.densities = dens; // absent = valeurs par défaut
        const sw = Number(o.swing);
        if (o.swing !== null && o.swing !== undefined && o.swing !== '' && Number.isFinite(sw)) orch.swing = Math.max(0.5, Math.min(0.75, sw)); // absent = « Auto »
        const ins = GF_BAND.bandSanitizeInstruments(o.instruments);   // timbres choisis par pupitre (band/band-catalog.js)
        if (Object.keys(ins).length) orch.instruments = ins;          // absent = Auto partout
        out.orchestration = orch;
    }
    return out;
}

// ===== Export : que mettre dans le fichier .json ? =====
// Toujours exportés : les accords (fondamentale, qualité, basse, durée, accord partagé dans une mesure), les signes de reprise et la
// signature rythmique (sans elle, l'import remet la grille en 4/4). Le reste se choisit, case par case (mode « Personnalisée »).
const EXPORT_OPTIONS = [
    { key: 'analysis', label: 'Analyse fonctionnelle', hint: 'degrés, modulations et personnalisations de l\'analyse, avec le chiffrage affiché sous chaque accord' },
    { key: 'notes', label: 'Annotations', hint: 'celles des mesures et celle de la grille, portées comprises' },
    { key: 'parts', label: 'Parties', hint: 'repères in, A, B… out' },
    { key: 'scales', label: 'Gammes', hint: 'la gamme choisie pour chaque accord' },
    { key: 'key', label: 'Tonalité et mode', hint: 'avec l\'orthographe ♯ / ♭' },
    { key: 'tempo', label: 'Tempo', hint: 'les battements par minute' },
    { key: 'orchestra', label: 'Orchestre', hint: 'style, rythme, swing et densités' },
    { key: 'mix', label: 'Volumes et réverbération', hint: 'le mixage de l\'orchestre' }
];
const EXPORT_MODES = ['full', 'grid', 'custom']; // complète (tout) · grille seule · personnalisée

// Cases cochées d'un mode : complète = tout, grille seule = rien ; en « personnalisée », on part de ce que l'utilisateur a coché.
function exportOptionsFor(mode, custom) {
    const on = (v) => EXPORT_OPTIONS.reduce((o, d) => { o[d.key] = v; return o; }, {});
    if (mode === 'grid') return on(false);
    if (mode !== 'custom') return on(true);
    const src = (custom && typeof custom === 'object') ? custom : {};
    const out = on(false);
    EXPORT_OPTIONS.forEach(d => { out[d.key] = src[d.key] === true; });
    return exportOptionsNormalized(out);
}

// L'analyse fonctionnelle se lit par rapport à la tonalité : elle l'emporte avec elle.
function exportOptionsNormalized(opts) {
    const out = {};
    EXPORT_OPTIONS.forEach(d => { out[d.key] = !!(opts && opts[d.key]); });
    if (out.analysis) out.key = true;
    return out;
}

// Grille à exporter : copie des blocs, sans ce qui n'est pas demandé (fnLabel / modKey, note, partStart / section / phrase, scaleId).
function filterGridForExport(grid, opts) {
    const o = exportOptionsNormalized(opts);
    const strip = (b, isSplit) => {
        const c = JSON.parse(JSON.stringify(b));
        delete c.harmonicFunction; // rôle interne du générateur de grilles, pas une analyse : jamais exporté
        if (!o.analysis) { delete c.fnLabel; delete c.fnFree; delete c.modKey; }
        if (!o.notes) { delete c.note; delete c.noteSpan; }
        if (!o.parts) { delete c.partStart; delete c.section; delete c.phrase; }
        if (!o.scales) delete c.scaleId;
        if (!isSplit && c.split && typeof c.split === 'object') c.split = strip(c.split, true);
        return c;
    };
    return (Array.isArray(grid) ? grid : []).map(b => strip(b, false));
}

// Analyse telle qu'elle s'affiche, ajoutée à la grille exportée (case « Analyse fonctionnelle ») : chaque bloc, et son 2d accord
// s'il en a un, reçoit `chordSymbol` (symbole affiché, ex. « B♭−6 ») et `fnShown` (fonction affichée sous l'accord : calculée
// automatiquement ou choisie par l'utilisateur, alors aussi dans `fnLabel`). Ces champs sont placés juste après `chordId` pour
// la lecture ; ils ne servent qu'à lire le fichier : l'import les ignore (sanitizeImportedGrid ne garde que les champs connus).
// read : { symbol(i, half), fn(i, half) } → texte affiché pour le bloc i (half : 0 = 1er accord, 1 = 2d accord de la mesure).
function annotateGridForExport(grid, read) {
    const put = (b, i, half) => {
        const out = {};
        Object.keys(b).forEach(k => {
            if (k === 'chordSymbol' || k === 'fnShown') return;
            out[k] = b[k];
            if (k === 'chordId') {
                const sym = read && read.symbol ? read.symbol(i, half) : '';
                const fn = read && read.fn ? read.fn(i, half) : '';
                if (sym) out.chordSymbol = String(sym);
                if (fn) out.fnShown = String(fn);
            }
        });
        return out;
    };
    return (Array.isArray(grid) ? grid : []).map((b, i) => {
        const c = put(b, i, 0);
        if (c.split && typeof c.split === 'object' && c.measures === 1) c.split = put(c.split, i, 1);
        return c;
    });
}

// Réglages à exporter : la signature rythmique y est toujours ; le reste selon les cases.
function filterSettingsForExport(settings, opts) {
    const o = exportOptionsNormalized(opts);
    const s = (settings && typeof settings === 'object') ? settings : {};
    const out = {};
    if (s.timeSignature !== undefined) out.timeSignature = s.timeSignature;
    if (o.key) ['key', 'quality', 'spell'].forEach(k => { if (s[k] !== undefined) out[k] = s[k]; });
    if (o.analysis && s.fnConvention !== undefined) out.fnConvention = s.fnConvention;
    if (o.notes && s.notes !== undefined) out.notes = s.notes;
    if (o.tempo && s.bpm !== undefined) out.bpm = s.bpm;
    const so = s.orchestration;
    if (so && typeof so === 'object' && (o.orchestra || o.mix)) {
        const orch = {};
        if (o.orchestra) ['mode', 'style', 'densities', 'swing', 'groove', 'instruments'].forEach(k => { if (so[k] !== undefined) orch[k] = so[k]; });
        if (o.mix) ['volumes', 'reverb'].forEach(k => { if (so[k] !== undefined) orch[k] = so[k]; });
        out.orchestration = orch;
    }
    return out;
}

// Phrase qui résume le contenu du fichier (affichée dans le pop-up).
function describeExport(opts) {
    const o = exportOptionsNormalized(opts);
    const base = 'accords, durées, reprises et signature rythmique';
    const extra = EXPORT_OPTIONS.filter(d => o[d.key]).map(d => d.label.toLowerCase());
    return extra.length ? `Le fichier contiendra : ${base}, plus ${extra.join(', ')}.` : `Le fichier contiendra la grille seule : ${base}.`;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { annotateGridForExport, AKSAK_METERS, aksakInfo, GRID_MAX_BLOCKS, MEASURE_NOTE_MAX, MEASURE_NOTE_SPAN_MAX, GRID_NOTE_MAX, NOTE_FONTS, NOTE_MAX_STAVES, NOTE_MAX_FRAMES, NOTE_MAX_CHORDS, NOTE_MAX_DRAWS, sanitizeNoteHtml, BAND_DENSITY_DEFAULTS, PART_LABELS, PART_FREE_MAX, cleanPartLabel, isPartLabel, FN_LABEL_MAX, FN_FREE_MAX, cleanFnLabel, freeFnGlyphs, cleanFreeFn, IMPORT_GROOVES, parseMeter, unpackSavedEntry, sanitizeImportedGrid, sanitizeImportedSettings,
        EXPORT_OPTIONS, EXPORT_MODES, exportOptionsFor, exportOptionsNormalized, filterGridForExport, filterSettingsForExport, describeExport };
}
