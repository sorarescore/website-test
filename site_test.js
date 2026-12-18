// Site de test uniquement (ajouté aux pages copiées, jamais au vrai site).
// 1. Message quand une action a besoin du serveur ; 2. filtres, tri, recherche et pages de /player-stats.
(function () {
    'use strict';

    // ---------- 1. Actions impossibles sans serveur ----------
    var minuteur;
    function message(texte) {
        var b = document.getElementById('message-site-test');
        if (!b) {
            b = document.createElement('div');
            b.id = 'message-site-test';
            b.setAttribute('role', 'status');
            b.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:90vw;' +
                'background:#1b2733;color:#fff;padding:10px 16px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.4);font-size:14px';
            document.body.appendChild(b);
        }
        b.textContent = texte;
        b.style.display = 'block';
        clearTimeout(minuteur);
        minuteur = setTimeout(function () { b.style.display = 'none'; }, 3500);
    }
    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[data-page-absente]');
        if (!a) return;
        e.preventDefault();
        message('Site de test : cette page n\'est pas disponible (' + a.dataset.pageAbsente + ').');
    }, true);
    document.addEventListener('submit', function (e) {
        var f = e.target;
        if ((f.getAttribute('method') || 'get').toLowerCase() !== 'post' && !f.hasAttribute('data-page-absente')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        message('Site de test : cette action a besoin du serveur, elle n\'est pas possible ici.');
    }, true);

    // ---------- 2. /player-stats ----------
    var PS = window.PS_TEST;
    if (!PS) return;
    var p = new URLSearchParams(location.search);
    var gw = p.get('gameweek') || PS.defaut;
    if (PS.semaines.indexOf(gw) === -1) gw = PS.gw;
    if (gw !== PS.gw) {
        location.replace(PS.base + '/player-stats' + (gw === PS.defaut ? '' : '-' + gw) + '.html' + location.search);
        return;
    }

    function liste(nom) { return p.getAll(nom + '[]').concat(p.getAll(nom)).filter(Boolean); }
    function nombre(v) { return v === null || v === '' || isNaN(v) ? null : Number(v); }
    function attribut(t) { return t.replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

    var NUM = {
        starter: ['Starter', '%'], play: ['Play chance', '%'], price: ['Price', ' €'], rating: ['Rating', ''], age: ['Age', ''],
        l5: ['L5', ''], ds5: ['DS5', ''], aa5: ['AA5', ''], l5_percent: ['Played L5', '%'],
        l10: ['L10', ''], ds10: ['DS10', ''], aa10: ['AA10', ''], l10_percent: ['Played L10', '%'],
        l40: ['L40', ''], ds40: ['DS40', ''], aa40: ['AA40', ''], l40_percent: ['Played L40', '%'],
        p_70: ['70+', '%'], aa_90: ['AA/90', ''], win: ['Win', '%'], cs: ['CS', '%'], three_gs: ['3GS', '%'],
        elo: ['Elo', ''], ps: ['PS', ''], ovr_fc26: ['OVR FC26', '']
    };
    var rarete = p.get('rarity') || 'limited';
    var typePrix = p.get('price_type') === 'floor' ? 'floor' : 'current_sale';
    var tri = p.get('sort_column') || (gw === '0' ? 'elo' : 'ps');
    var sens = p.get('sort_direction') || (tri === 'ps' || gw === '0' ? 'desc' : 'asc');
    var page = Math.max(1, parseInt(p.get('page'), 10) || 1), PAR_PAGE = 25;

    function valeur(d, c) {
        var v = c === 'price' ? d['prix_' + typePrix + '_' + rarete] : d[c];
        return v === undefined ? null : v;
    }
    function simple(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

    function garde(d) {
        var i, v, choix;
        var egal = ['contest', 'u23', 'home_away'];
        for (i = 0; i < egal.length; i++) {
            v = p.get(egal[i]);
            if (v && d[egal[i]] !== v) return false;
        }
        // Eligibility : le joueur doit avoir cette version (une ligne réunit IS et CL)
        v = p.get('is_classic');
        if (v && (d.versions || [d.is_classic]).indexOf(v) === -1) return false;
        if (p.get('continent') && String(d.continent || '').indexOf(p.get('continent')) === -1) return false;
        var multi = ['league', 'status'];
        for (i = 0; i < multi.length; i++) {
            choix = liste(multi[i]);
            if (choix.length && choix.indexOf(String(d[multi[i]])) === -1) return false;
        }
        // Position : un joueur peut avoir plusieurs postes (pastilles de la ligne), comme sur le vrai site
        choix = liste('position');
        if (choix.length && !choix.some(function (x) { return (d._postes || [d.position]).indexOf(x) !== -1; })) return false;
        v = simple(p.get('search'));
        if (v && simple(d.name).indexOf(v) === -1 && simple(d.team).indexOf(v) === -1) return false;
        for (var c in NUM) {
            var min = nombre(p.get(c + '-min')), max = nombre(p.get(c + '-max')), x = valeur(d, c);
            if (min !== null && (x === null || x < min)) return false;
            if (max !== null && (x === null || x > max)) return false;
        }
        return true;
    }

    // Comme MySQL : les valeurs vides sont les plus petites ; à égalité, L5 puis L10 décroissants
    function cmp(x, y) {
        if (x === undefined) x = null;
        if (y === undefined) y = null;
        if (x === y) return 0;
        if (x === null) return -1;
        if (y === null) return 1;
        return typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y)) : x - y;
    }
    function compare(a, b) {
        var va = valeur(a.d, tri), vb = valeur(b.d, tri);
        if (tri === 'rating') { va = 'SABCDEF'.indexOf(va || ' '); vb = 'SABCDEF'.indexOf(vb || ' '); }
        return (sens === 'desc' ? -1 : 1) * cmp(va, vb) || cmp(b.d.l5, a.d.l5) || cmp(b.d.l10, a.d.l10);
    }

    function adresse(change) {
        var q = new URLSearchParams(location.search);
        q.set('gameweek', gw);
        q.set('filter_submitted', '1');
        q.delete('page');
        Object.keys(change).forEach(function (k) { q.set(k, change[k]); });
        return location.pathname + '?' + q.toString();
    }

    // Barre d'outils et panneau : remis dans l'état demandé par l'adresse
    function etatFormulaires() {
        var f = document.getElementById('filter-form');
        if (f) {
            ['continent', 'contest', 'u23', 'is_classic', 'rarity', 'price_type', 'home_away'].forEach(function (n) {
                var s = f.querySelector('select[name="' + n + '"]');
                if (s) s.value = p.get(n) || (n === 'rarity' ? 'limited' : '');
            });
            ['league', 'position', 'status'].forEach(function (n) {
                var choix = liste(n);
                f.querySelectorAll('input[name="' + n + '[]"]').forEach(function (c) { c.checked = choix.indexOf(c.value) !== -1; });
                var s = f.querySelector('select[name="' + n + '[]"]');
                if (s) s.value = choix[0] || '';
            });
            f.querySelectorAll('input[type="number"]').forEach(function (i) {
                i.value = p.get(i.name) || '';
                if (i.value && i.closest('.ps-range')) i.closest('.ps-range').classList.add('is-active');
            });
            var caches = { gameweek: gw, sort_column: tri, sort_direction: sens, search: p.get('search') || '' };
            f.querySelectorAll('input[type="hidden"]').forEach(function (i) { if (i.name in caches) i.value = caches[i.name]; });
        }
        var r = document.querySelector('form.ps-search');
        if (r) {
            r.querySelectorAll('input[type="hidden"]').forEach(function (i) { i.remove(); });
            var q = new URLSearchParams(location.search);
            q.set('filter_submitted', '1');
            q.set('gameweek', gw);
            q.delete('search');
            q.delete('page');
            q.forEach(function (v, k) {
                var i = document.createElement('input');
                i.type = 'hidden';
                i.name = k;
                i.value = v;
                r.insertBefore(i, r.firstChild);
            });
            r.querySelector('input[name="search"]').value = p.get('search') || '';
        }
        var curseur = document.getElementById('play-slider'), min = Number(p.get('play-min') || 0);
        if (curseur) {
            curseur.value = min;
            document.getElementById('play-val').textContent = min > 0 ? min + '%' : 'Off';
        }
        if (/gallery_only=1/.test(location.search)) {
            message('Site de test : « Pro cards » et « Set cards » demandent la galerie Sorare. Tous les joueurs sont affichés.');
        }
    }

    function pastilles() {
        var zone = document.querySelector('.ps-chips');
        if (!zone) return;
        var ligues = {}, l = [];
        document.querySelectorAll('#filter-form input[name="league[]"]').forEach(function (i) { ligues[i.value] = i.parentElement.textContent.trim(); });
        if (p.get('continent')) l.push(['Continent: ' + p.get('continent'), 'continent']);
        if (p.get('contest')) l.push(['Contest: ' + p.get('contest'), 'contest']);
        liste('league').forEach(function (v) { l.push(['League: ' + (ligues[v] || v), 'league', v]); });
        liste('position').forEach(function (v) { l.push(['Position: ' + v, 'position', v]); });
        liste('status').forEach(function (v) { l.push(['Status: ' + v, 'status', v]); });
        if (p.get('u23')) l.push(['U23: ' + p.get('u23'), 'u23']);
        if (p.get('is_classic')) l.push(['Eligibility: ' + p.get('is_classic'), 'is_classic']);
        var nom = rarete.replace(/_/g, ' ');
        l.push(['Rarity: ' + nom.charAt(0).toUpperCase() + nom.slice(1), 'rarity']);
        if (p.get('price_type') === 'floor') l.push(['Price: Floor', 'price_type']);
        if (p.get('search')) l.push(['Search: ' + p.get('search'), 'search']);
        if (p.get('home_away')) l.push(['Home/Away: ' + (p.get('home_away') === '🏠' ? 'Home' : 'Away'), 'home_away']);
        for (var c in NUM) {
            if (p.get(c + '-min')) l.push([NUM[c][0] + ' ≥ ' + p.get(c + '-min').replace('.', ',') + NUM[c][1], c + '-min']);
            if (p.get(c + '-max')) l.push([NUM[c][0] + ' ≤ ' + p.get(c + '-max').replace('.', ',') + NUM[c][1], c + '-max']);
        }
        var croix = zone.querySelector('.ps-chip-x'), icone = croix ? croix.innerHTML : '✕';
        zone.innerHTML = '';
        l.forEach(function (x) {
            var s = document.createElement('span'), b = document.createElement('button');
            s.className = 'ps-chip';
            s.textContent = x[0] + ' ';
            b.type = 'button';
            b.className = 'ps-chip-x';
            b.innerHTML = icone;
            b.setAttribute('aria-label', 'Remove filter ' + x[0]);
            b.onclick = function () { if (x.length > 2) window.removeArrayFilter(x[1], x[2]); else window.removeFilter(x[1]); };
            s.appendChild(b);
            zone.appendChild(s);
        });
        var actifs = l.length - 1, bouton = document.getElementById('filterToggle');
        if (actifs > 0) {
            var t = document.createElement('button');
            t.type = 'button';
            t.className = 'ps-chip-clear';
            t.textContent = 'Clear all';
            t.onclick = function () { document.getElementById('reset-filter').click(); };
            zone.appendChild(t);
        }
        if (bouton) {
            var n = bouton.querySelector('.ps-count');
            if (n) n.remove();
            bouton.classList.toggle('has-active', actifs > 0);
            if (actifs > 0) bouton.insertAdjacentHTML('beforeend', '<span class="ps-count">' + actifs + '</span>');
        }
    }

    function entetes(tableau) {
        tableau.querySelectorAll('thead a[href]').forEach(function (a) {
            var c = new URL(a.href, location.href).searchParams.get('sort_column');
            if (!c) return;
            a.href = adresse({ sort_column: c, sort_direction: c === tri && sens === 'asc' ? 'desc' : 'asc' });
            a.querySelectorAll('i[class*="fa-sort"]').forEach(function (i) { i.remove(); });
            if (c === tri) a.insertAdjacentHTML('beforeend', ' <i class="fas fa-sort-' + (sens === 'asc' ? 'up' : 'down') + '"></i>');
        });
    }

    function pagination(tableau, total) {
        var navs = document.querySelectorAll('.ps-page nav'), nav = null, n = Math.ceil(total / PAR_PAGE);
        navs.forEach(function (x) { if (x.querySelector('.pagination')) nav = x; });
        if (!nav) {
            nav = document.createElement('nav');
            (tableau.closest('.card') || tableau.parentElement).insertAdjacentElement('afterend', nav);
        }
        nav.className = 'd-flex flex-wrap align-items-center justify-content-between gap-2';
        function lien(i, texte, inactif, actif) {
            return '<li class="page-item' + (inactif ? ' disabled' : '') + (actif ? ' active' : '') + '">' + (inactif || actif
                ? '<span class="page-link">' + texte + '</span>'
                : '<a class="page-link" href="' + attribut(adresse({ page: i })) + '">' + texte + '</a>') + '</li>';
        }
        var debut = total ? (page - 1) * PAR_PAGE + 1 : 0;
        var contenu = '<p class="small text-muted mb-0">Showing <span class="fw-semibold">' + debut + '</span> to <span class="fw-semibold">' +
            Math.min(total, page * PAR_PAGE) + '</span> of <span class="fw-semibold">' + total + '</span> results</p>';
        if (n > 1) {
            contenu += '<ul class="pagination mb-0">' + lien(page - 1, '‹', page <= 1);
            for (var i = 1; i <= n; i++) contenu += lien(i, i, false, i === page);
            contenu += lien(page + 1, '›', page >= n) + '</ul>';
        }
        nav.innerHTML = contenu;
    }

    var NOMS_POSTES = { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FOR: 'Forward' };
    // Filtre de version (IS / CL) : poste sans cette version barré en rouge, version exclue estompée, comme sur le vrai site
    function marqueVersion(corps) {
        var v = p.get('is_classic'), cle = v === 'Classic' ? 'cl' : (v ? 'is' : null);
        if (!cle) return;
        corps.querySelectorAll('.ps-pill').forEach(function (pill) {
            if (!pill.querySelector('.ps-v.' + cle)) pill.classList.add('ko');
            pill.querySelectorAll('.ps-v').forEach(function (b) { if (!b.classList.contains(cle)) b.classList.add('off'); });
        });
        corps.querySelectorAll('.ps-price .ps-v').forEach(function (b) { if (!b.classList.contains(cle)) b.parentNode.classList.add('dim'); });
    }
    // Boutons rapides Positions et Version : option active selon l'adresse
    function boutonsRapides() {
        var postes = liste('position'), version = p.get('is_classic') || '';
        document.querySelectorAll('.ps-seg[aria-label="Positions"] button').forEach(function (b) {
            var m = /psTogglePosition\('([^']*)'\)/.exec(b.getAttribute('onclick') || ''), on = !!m && postes.indexOf(m[1]) !== -1;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        document.querySelectorAll('.ps-seg[aria-label="Card version"] button').forEach(function (b) {
            var m = /psSetVersion\('([^']*)'\)/.exec(b.getAttribute('onclick') || ''), on = m && m[1] === version;
            b.classList.toggle('on', !!on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function affiche(lignes) {
        var corps = document.querySelector('.ps-table tbody');
        if (!corps) return;
        lignes.forEach(function (l) {
            if (l.d._postes) return;
            l.d._postes = (l.h.match(/class="ps-pill[^"]*"[^>]*>(GK|DEF|MID|FOR)/g) || []).map(function (x) { return NOMS_POSTES[x.slice(-3).replace('>', '')]; });
        });
        var tableau = corps.closest('table'), colPrix = -1;
        var retenues = lignes.filter(function (l) { return garde(l.d); }).sort(compare);
        page = Math.min(page, Math.max(1, Math.ceil(retenues.length / PAR_PAGE)));
        var visibles = retenues.slice((page - 1) * PAR_PAGE, page * PAR_PAGE);
        tableau.querySelectorAll('thead th').forEach(function (th, i) { if (th.querySelector('a[href*="sort_column=price"]')) colPrix = i; });
        corps.innerHTML = visibles.map(function (l) { return l.h; }).join('') ||
            '<tr><td colspan="30" style="text-align:center;padding:2rem">No player matches these filters.</td></tr>';
        if (colPrix >= 0) {
            visibles.forEach(function (l, i) {
                function texte(v) {
                    return v === null || v === undefined ? '<span class="ps-empty">–</span>'
                        : Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '&nbsp;€';
                }
                var cellule = corps.rows[i].cells[colPrix], badges = cellule.querySelectorAll('.ps-price .ps-v');
                // Une ligne par version (IS / CL) comme sur le vrai site : on ne change que les montants
                if (badges.length) {
                    badges.forEach(function (b) {
                        var version = b.classList.contains('cl') ? 'cl' : 'is';
                        while (b.nextSibling) b.parentNode.removeChild(b.nextSibling);
                        b.insertAdjacentHTML('afterend', texte(l.d['prix_' + typePrix + '_' + rarete + '_' + version]));
                    });
                } else {
                    cellule.innerHTML = texte(valeur(l.d, 'price'));
                }
            });
        }
        marqueVersion(corps);
        boutonsRapides();
        entetes(tableau);
        pagination(tableau, retenues.length);
        document.documentElement.dataset.psTest = retenues.length;
    }

    etatFormulaires();
    pastilles();
    fetch(PS.base + '/donnees/player-stats-' + gw + '.json')
        .then(function (r) { return r.json(); })
        .then(affiche)
        .catch(function (e) { console.error(e); message('Site de test : données de la page introuvables.'); });
})();
