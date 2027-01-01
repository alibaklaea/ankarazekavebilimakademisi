/* Turnuva sonuçları — zengin görünümler (site ve telefon uygulaması):
   sporcu sıralaması (madalya, tur tur sonuç şeridi, birincilik şansı), eşlendirme masa kartları,
   sporcu kartı (kiminle oynadı, renk, sonuç, toplam, grafik), İlkokul + Ortaokul birleşik sıralama.
   Turnuva Paylaş programının arayuz/sonuc.js'i ile aynı hesap; sporcu burada adıyla eşlenir.
   window.TrnSonuc; turnuva.js varsa onu kullanır, yoksa eski tablolar çizilir. */
(function () {
  'use strict';
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var katla = function (s) {
    return String(s || '').toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/[çğıöşü]/g, function (c) { return { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u' }[c]; });
  };
  function p(n) {
    if (n == null || n === '' || typeof n !== 'number' || isNaN(n)) return n == null ? '' : e(n);
    if (Math.abs(n * 2 - Math.round(n * 2)) < 1e-9) { var t = Math.floor(n), y = n - t > 0.25; return (t || !y ? t : '') + (y ? '½' : ''); }
    return n.toFixed(2).replace('.', ',');
  }
  function p2(n) { return typeof n === 'number' ? n.toFixed(2).replace('.', ',') : p(n); }
  function yuzde(x) { if (x == null) return ''; if (x === 0) return '%0'; var v = x * 100; return v >= 99.95 ? '%100' : v > 0 && v < 0.1 ? '<%0,1' : '%' + (v >= 10 ? Math.round(v) : v.toFixed(1).replace('.', ',')); }
  function bas(ad) { var k = String(ad || '').trim().split(/\s+/); return ((k[0] || '?').charAt(0) + (k.length > 1 ? k[k.length - 1].charAt(0) : '')).toLocaleUpperCase('tr'); }
  function renkAd(s, yedek) { return String(s || yedek).replace(/^white$/i, 'Beyaz').replace(/^black$/i, 'Siyah'); }

  // "1-0" → [sol, sağ, oynandı mı]; hükmen "+--" / "--+"
  function coz(s) {
    s = String(s || '').replace(/\s+/g, '').replace(/1\/2/g, '½').replace(/[Ff]/g, '').replace(/:/g, '-').replace(/[–−]/g, '-');
    var m = s.match(/^(1|0|½|0\.5)-(1|0|½|0\.5)$/);
    if (m) { var v = function (x) { return x === '½' || x === '0.5' ? 0.5 : +x; }; return [v(m[1]), v(m[2]), true]; }
    if (/^\+-+$/.test(s)) return [1, 0, false];
    if (/^-+\+$/.test(s)) return [0, 1, false];
    if (/^-{2,3}$/.test(s)) return [0, 0, false];
    return null;
  }
  function bayPuan(s) {
    s = String(s || '').replace(/\s+/g, '').replace(/1\/2/g, '½');
    if (/^1/.test(s) || /^\+/.test(s)) return 1;
    if (/^½|^0\.5/.test(s)) return 0.5;
    if (/^0/.test(s) || /^-/.test(s)) return 0;
    return null;
  }
  function turNolari(T) { return Object.keys(T.turlar || {}).map(Number).sort(function (a, b) { return a - b; }); }

  // ------------------------------------------------------------ oyuncu geçmişi (adla)
  var gOnbellek = { T: null, G: null };
  function gecmis(T) {
    if (gOnbellek.T === T) return gOnbellek.G;
    var G = {}, TT = T.turlar || {};
    var kayit = function (x) {
      var k = x.ad;
      if (!G[k]) G[k] = { ad: x.ad, no: x.no, kulup: x.kulup || '', ilce: x.ilce || '', turlar: {} };
      if (!G[k].kulup && x.kulup) G[k].kulup = x.kulup;
      if (!G[k].ilce && x.ilce) G[k].ilce = x.ilce;
      if (G[k].no == null && x.no != null) G[k].no = x.no;
      return G[k];
    };
    (T.sporcular || []).forEach(kayit);
    turNolari(T).forEach(function (n) {
      var t = TT[n];
      (t.masalar || []).forEach(function (m) {
        if (!m.sol || !m.sag) return;
        var r = coz(m.sonuc), a = kayit(m.sol), b = kayit(m.sag);
        a.turlar[n] = { tur: n, masa: m.masa, renk: 'sol', rakip: b.ad, puan: r ? r[0] : null, oynandi: r ? r[2] : null };
        b.turlar[n] = { tur: n, masa: m.masa, renk: 'sag', rakip: a.ad, puan: r ? r[1] : null, oynandi: r ? r[2] : null };
      });
      (t.bay || []).forEach(function (y) { var a = kayit(y); a.turlar[n] = { tur: n, bay: true, puan: bayPuan(y.sonuc), gelmedi: /^0/.test(y.sonuc || '') }; });
    });
    Object.keys(G).forEach(function (k) {
      var g = G[k], top = 0, gal = 0, ber = 0, mag = 0, oy = 0;
      Object.keys(g.turlar).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
        var x = g.turlar[n];
        if (x.puan != null) { top += x.puan; x.toplam = top; if (!x.bay) { oy++; if (x.puan === 1) gal++; else if (x.puan === 0.5) ber++; else mag++; } }
      });
      g.puan = top; g.gal = gal; g.ber = ber; g.mag = mag; g.oyun = oy;
    });
    gOnbellek = { T: T, G: G };
    return G;
  }

  // ------------------------------------------------------------ birincilik şansı
  // Kalan masalar ve turlar rastgele oynatılır (beraberlik oranı bu turnuvadaki gerçek orandan); sonraki turlar puan
  // gruplarına göre eşlendirilir, aynı iki sporcu yeniden eşleşmez. Puan eşitliğinde şans paylaştırılır.
  var sOnbellek = { imza: '', sonuc: null };
  function birincilikSansi(T) {
    var G = gecmis(T), Hs = T.hesap || {}, TT = T.turlar || {}, turNo = turNolari(T), son = turNo.length ? turNo[turNo.length - 1] : 0;
    var toplamTur = Math.max(+Hs.toplamTur || 0, son);
    var A = Object.keys(G).filter(function (k) { return Object.keys(G[k].turlar).length; });
    if (!toplamTur || !A.length) return null;
    var imza = JSON.stringify([toplamTur, T.durum, TT]);
    if (sOnbellek.imza === imza) return sOnbellek.sonuc;
    var oy = 0, ber = 0;
    turNo.forEach(function (n) { (TT[n].masalar || []).forEach(function (m) { var r = coz(m.sonuc); if (r && r[2]) { oy++; if (r[0] === 0.5) ber++; } }); });
    var pBer = oy >= 10 ? Math.min(0.5, Math.max(0.03, ber / oy)) : 0.1;
    var sabit = {}, eksik = [], gEs = {};
    A.forEach(function (k) { sabit[k] = 0; });
    turNo.forEach(function (n) {
      (TT[n].masalar || []).forEach(function (m) {
        if (!m.sol || !m.sag) return;
        var a = m.sol.ad, b = m.sag.ad, r = coz(m.sonuc);
        gEs[a + '|' + b] = gEs[b + '|' + a] = 1;
        if (r) { sabit[a] = (sabit[a] || 0) + r[0]; sabit[b] = (sabit[b] || 0) + r[1]; } else eksik.push([a, b]);
      });
      (TT[n].bay || []).forEach(function (y) { var v = bayPuan(y.sonuc); if (v != null) sabit[y.ad] = (sabit[y.ad] || 0) + v; else eksik.push([y.ad, null]); });
    });
    var kalanTur = Math.max(0, toplamTur - son), S = {};
    A.forEach(function (k) { S[k] = 0; });
    if (T.durum === 'bitti' || (!eksik.length && !kalanTur)) {
      sOnbellek = { imza: imza, sonuc: { S: S, kesin: true } };
      return sOnbellek.sonuc;
    }
    var N = A.length, DENEME = N > 150 ? 1500 : 4000;
    // aynı veri → aynı sonuç (sayfa yenilenince yüzde oynamasın): veriden tohumlanan rastgele sayı
    var tohum = 2166136261; for (var c = 0; c < imza.length; c++) { tohum ^= imza.charCodeAt(c); tohum = Math.imul(tohum, 16777619); }
    var rnd = function () { tohum = (tohum + 0x6D2B79F5) | 0; var t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    var oyna = function () { var u = rnd(); return u < pBer ? [0.5, 0.5] : u < pBer + (1 - pBer) / 2 ? [1, 0] : [0, 1]; };
    for (var d = 0; d < DENEME; d++) {
      var P = {}, es = Object.create(gEs);
      A.forEach(function (k) { P[k] = sabit[k] || 0; });
      eksik.forEach(function (x) { if (!x[1]) { P[x[0]] += 1; return; } var r = oyna(); P[x[0]] += r[0]; P[x[1]] += r[1]; });
      for (var t = 0; t < kalanTur; t++) {
        var bos = A.slice().sort(function (a, b) { return P[b] - P[a] || rnd() - 0.5; });
        if (bos.length % 2) { var by = bos.pop(); P[by] += 1; }
        while (bos.length) {
          var a = bos.shift(), j = 0;
          while (j < bos.length - 1 && es[a + '|' + bos[j]]) j++;
          var b = bos.splice(j, 1)[0]; es[a + '|' + b] = es[b + '|' + a] = 1;
          var r = oyna(); P[a] += r[0]; P[b] += r[1];
        }
      }
      var enc = -1, ust = [];
      for (var i = 0; i < N; i++) { var k = A[i]; if (P[k] > enc) { enc = P[k]; ust = [k]; } else if (P[k] === enc) ust.push(k); }
      for (var u = 0; u < ust.length; u++) S[ust[u]] += 1 / ust.length;
    }
    A.forEach(function (k) { S[k] /= DENEME; });
    sOnbellek = { imza: imza, sonuc: { S: S, kesin: false, kalanTur: kalanTur, eksik: eksik.length, deneme: DENEME, pBer: pBer } };
    return sOnbellek.sonuc;
  }

  // ------------------------------------------------------------ küçük parçalar
  function cip(x, G, sol, sag) {
    if (!x) return '<i class="sc bos" title="Bu turda yok"></i>';
    if (x.bay) return '<i class="sc bay" title="' + x.tur + '. tur: ' + (x.gelmedi ? 'gelmedi' : 'bay') + '">' + (x.gelmedi ? '–' : 'B') + '</i>';
    var rk = G[x.rakip], renk = x.renk === 'sol' ? sol : sag;
    var sinif = x.puan == null ? 'bek' : x.puan === 1 ? 'g' : x.puan === 0.5 ? 'b' : 'm';
    var yaz = x.puan == null ? '·' : x.puan === 1 ? (x.oynandi === false ? '+' : '1') : x.puan === 0.5 ? '½' : (x.oynandi === false ? '−' : '0');
    return '<i class="sc ' + sinif + ' ' + x.renk + '" title="' + x.tur + '. tur · ' + e(renk) + ' · ' + e(rk ? rk.ad : '?') + (x.puan == null ? ' · oynanıyor' : '') + '">' + yaz + '</i>';
  }
  function seri(g, turlar, G, sol, sag) { return '<span class="seri">' + turlar.map(function (n) { return cip(g.turlar[n], G, sol, sag); }).join('') + '</span>'; }
  function sansCubuk(v) {
    var w = Math.max(v > 0 ? 3 : 0, Math.round(v * 100));
    return '<span class="sans"><span class="sans-cubuk"><i style="width:' + w + '%"></i></span><b>' + yuzde(v) + '</b></span>';
  }
  function madalya(s, es) { return es ? '' : s <= 3 ? '<span class="madalya m' + s + '" aria-label="' + s + '.">' + s + '</span>' : e(s); }
  function renkler(T, turlar) { var t = (T.turlar || {})[turlar[0]] || {}; return [renkAd(t.solEtiket, 'Beyaz'), renkAd(t.sagEtiket, 'Siyah')]; }

  // ------------------------------------------------------------ sporcu sıralaması
  function sporcuTablo(T, k, grupEtiket) {
    var Hs = T.hesap, L = Hs.sporcu[k]; if (!L) return '';
    var G = gecmis(T), sonK = Math.max.apply(null, Object.keys(Hs.sporcu).map(Number));
    var turlar = turNolari(T).filter(function (n) { return n <= k; });
    var sans = k === sonK && T.durum !== 'bitti' ? birincilikSansi(T) : null, sansVar = sans && !sans.kesin;
    var rk = renkler(T, turlar), il = Hs.tip === 'il';
    var ol = Hs.olcutler.map(function (o, i) { return { o: o, ad: Hs.adlar[i] }; });
    var h = '<div class="tablo-kap"><table class="trn zengin"><thead><tr><th class="sag">Sıra</th><th>Sporcu</th>' +
      (il ? '<th class="okulsut">İlçe</th>' : '') + (turlar.length ? '<th class="seri-sut">Tur tur</th>' : '') + '<th class="sag">Puan</th>' +
      ol.map(function (x, i) { return '<th class="sag eb' + (i ? ' eb2' : '') + '">' + e(x.ad) + '</th>'; }).join('') +
      (sansVar ? '<th class="sag sans-sut" title="Kalan oyunlar ' + sans.deneme + ' kez benzetildi">Birincilik</th>' : '') + '</tr></thead><tbody>' +
      L.map(function (r, i) {
        var es = i && L[i - 1].sira === r.sira, g = G[r.ad] || { turlar: {} };
        return '<tr data-ara="' + e(katla(r.ad + ' ' + (r.kulup || '') + ' ' + (r.ilce || ''))) + '"' + (r.sira <= 3 && !es ? ' class="ilk' + r.sira + '"' : '') + '>' +
          '<td class="sag no">' + madalya(r.sira, es) + '</td>' +
          '<td><div class="kisi"><span class="avatar" aria-hidden="true">' + e(bas(r.ad)) + '</span><div class="kisi-ad"><button class="sporcu" data-ad="' + e(r.ad) + '">' + e(r.ad) + '</button>' +
            '<span class="uye">' + e(r.kulup || '') + (il && r.ilce ? '<span class="mobil-ilce"> · ' + e(r.ilce) + '</span>' : '') + '</span>' +
            (turlar.length ? '<span class="seri-mobil">' + seri(g, turlar, G, rk[0], rk[1]) + '</span>' : '') + '</div></div></td>' +
          (il ? '<td class="okulsut">' + e(r.ilce || '—') + '</td>' : '') +
          (turlar.length ? '<td class="seri-sut">' + seri(g, turlar, G, rk[0], rk[1]) + '</td>' : '') +
          '<td class="sag puan">' + p(r.puan) + '</td>' +
          ol.map(function (x, j) { return '<td class="sag eb' + (j ? ' eb2' : '') + '">' + (x.o === 'SB' ? p2(r.eb[x.o]) : p(r.eb[x.o])) + '</td>'; }).join('') +
          (sansVar ? '<td class="sag sans-sut">' + sansCubuk(sans.S[r.ad] || 0) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="lejant" aria-hidden="true"><span><i class="sc g">1</i> kazandı</span><span><i class="sc b">½</i> berabere</span><span><i class="sc m">0</i> kaybetti</span><span><i class="sc bay">B</i> bay</span>' +
        '<span><i class="sc bek">·</i> oynanıyor</span><span><i class="renk-nokta sol"></i> ' + e(rk[0]) + '</span><span><i class="renk-nokta sag"></i> ' + e(rk[1]) + '</span></p>';
    if (sansVar) h += '<p class="kucuk aciklama sans-not"><b>Birincilik şansı:</b> kalan ' + (sans.eksik ? sans.eksik + ' masa' + (sans.kalanTur ? ' ve ' : '') : '') + (sans.kalanTur ? sans.kalanTur + ' tur' : '') +
      ' ' + sans.deneme.toLocaleString('tr-TR') + ' kez rastgele oynatıldı (beraberlik oranı bu turnuvadaki gibi %' + Math.round(sans.pBer * 100) + '); puan eşitliğinde şans paylaştırıldı. Tahmindir, sıralama değildir.</p>';
    return h;
  }

  // ------------------------------------------------------------ eşlendirme / sonuçlar (masa kartları)
  function eslendirme(T, n) {
    var t = (T.turlar || {})[n]; if (!t) return '';
    var okulu = {}; (T.sporcular || []).forEach(function (s) { okulu[s.ad] = s.kulup || ''; });
    var gk = function (x) { return x.kulup || okulu[x.ad] || ''; };
    var M = t.masalar || [], biten = M.filter(function (m) { return coz(m.sonuc); }).length, top = M.length;
    var sol = renkAd(t.solEtiket, 'Beyaz'), sag = renkAd(t.sagEtiket, 'Siyah'), renkli = /^(beyaz|siyah)$/i.test(sol);
    var taraf = function (x, puan, yer) {
      var s = puan == null ? '' : puan === 1 ? ' kazandi' : puan === 0.5 ? ' berabere' : ' kaybetti';
      return '<button type="button" class="sporcu taraf ' + yer + s + '" data-ad="' + e(x.ad) + '">' +
        (renkli ? '<span class="renk-nokta ' + yer + '" title="' + e(yer === 'sol' ? sol : sag) + '"></span>' : '') +
        '<span class="t-ad"><b>' + e(x.ad) + '</b><small>' + e(gk(x)) + '</small></span>' +
        '<span class="t-puan" title="Tur başındaki puan">' + p(x.puan) + '</span></button>';
    };
    return '<div class="esle-ozet"><div><b>' + (top && biten >= top ? n + '. tur tamamlandı' : n + '. tur') + '</b><span>' + biten + ' / ' + top + ' masa sonuçlandı</span></div>' +
        '<span class="ilerle" role="progressbar" aria-valuemin="0" aria-valuemax="' + top + '" aria-valuenow="' + biten + '"><i style="width:' + (top ? Math.round(biten / top * 100) : 0) + '%"></i></span></div>' +
      '<div class="masa-bas" aria-hidden="true"><span>Masa</span><span>' + e(sol) + '</span><span class="orta">Sonuç</span><span class="sagda">' + e(sag) + '</span></div>' +
      '<div class="masalar">' + M.map(function (m) {
        var r = coz(m.sonuc);
        return '<div class="masa' + (r ? '' : ' suruyor') + '" data-ara="' + e(katla(m.sol.ad + ' ' + m.sag.ad + ' ' + gk(m.sol) + ' ' + gk(m.sag))) + '">' +
          '<span class="masa-no"><small>Masa</small>' + e(m.masa == null ? '' : m.masa) + '</span>' +
          taraf(m.sol, r ? r[0] : null, 'sol') +
          '<span class="skor' + (r ? '' : ' bek') + '">' + (r ? '<span class="sk">' + (r[2] ? p(r[0]) + '<i>–</i>' + p(r[1]) : (r[0] ? '+<i>–</i>−' : r[1] ? '−<i>–</i>+' : '−<i>–</i>−')) + '</span>' + (r[2] ? '' : '<small>hükmen</small>') : '<span class="oynaniyor">oynanıyor</span>') + '</span>' +
          taraf(m.sag, r ? r[1] : null, 'sag') + '</div>';
      }).join('') + '</div>' +
      ((t.bay || []).length ? '<div class="bay-satir"><b>Bay</b>' + t.bay.map(function (y) {
        var v = bayPuan(y.sonuc);
        return '<button type="button" class="sporcu bay-k" data-ad="' + e(y.ad) + '" data-ara="' + e(katla(y.ad + ' ' + gk(y))) + '">' + e(y.ad) + ' <small>' + e(gk(y)) + '</small> <em' + (/^0/.test(y.sonuc || '') ? ' class="gelmedi"' : '') + '>' + (/^0/.test(y.sonuc || '') ? 'gelmedi' : v == null ? '' : p(v) + ' puan') + '</em></button>';
      }).join('') + '</div>' : '');
  }

  // ------------------------------------------------------------ sporcu kartı (pencere)
  function sporcuKarti(T, isim, ekDugmeler) {
    var G = gecmis(T), g = G[isim]; if (!g) return '';
    var Hs = T.hesap || {}, S = Hs.sporcu || {}, sonK = Math.max.apply(null, Object.keys(S).map(Number).concat([0]));
    var satir = sonK ? (S[sonK] || []).filter(function (r) { return r.ad === isim; })[0] : null;
    var sans = T.durum !== 'bitti' ? birincilikSansi(T) : null, sv = sans && !sans.kesin ? sans.S[isim] : null;
    var turlar = Object.keys(g.turlar).map(Number).sort(function (a, b) { return a - b; });
    var rk = renkler(T, turNolari(T));
    var rakipler = turlar.map(function (n) { return g.turlar[n]; }).filter(function (x) { return x.rakip && G[x.rakip]; });
    var rakOrt = rakipler.length ? rakipler.reduce(function (a, x) { return a + G[x.rakip].puan; }, 0) / rakipler.length : null;
    var oynanan = turlar.filter(function (n) { return g.turlar[n].puan != null; }).length;
    var yuz = oynanan ? g.puan / oynanan : null;
    var W = 320, H = 86, enc = Math.max(1, turlar.length), pts = [[0, 0]];
    turlar.forEach(function (n, i) { var x = g.turlar[n]; if (x.toplam != null) pts.push([i + 1, x.toplam]); });
    var sx = function (i) { return 14 + i / enc * (W - 28); }, sy = function (v) { return H - 14 - v / enc * (H - 28); };
    var yol = pts.map(function (q, i) { return (i ? 'L' : 'M') + sx(q[0]).toFixed(1) + ' ' + sy(q[1]).toFixed(1); }).join(' ');
    var grafik = pts.length > 1 ? '<figure class="gelisim"><figcaption>Puan gelişimi</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tur tur toplam puan">' +
      '<path d="M14 ' + sy(0) + ' L' + (W - 14) + ' ' + sy(enc) + '" class="ideal"/>' +
      '<path d="' + yol + ' L' + sx(pts[pts.length - 1][0]).toFixed(1) + ' ' + sy(0) + ' L14 ' + sy(0) + 'Z" class="alan"/><path d="' + yol + '" class="cizgi"/>' +
      pts.slice(1).map(function (q) { return '<circle cx="' + sx(q[0]).toFixed(1) + '" cy="' + sy(q[1]).toFixed(1) + '" r="3.5"/>'; }).join('') + '</svg></figure>' : '';
    return '<div class="pencere-ic kart" role="dialog" aria-modal="true" aria-label="' + e(isim) + '">' +
      '<button class="kapat" aria-label="Kapat">×</button>' +
      '<div class="kart-ust"><span class="avatar buyuk" aria-hidden="true">' + e(bas(isim)) + '</span><div><p class="etiket">' + e(g.kulup || '') + (g.ilce ? ' · ' + e(g.ilce) : '') + '</p><h2>' + e(isim) + '</h2></div></div>' +
      '<div class="ozet istat">' +
        '<div><b>' + (satir ? e(satir.sira) + '.' : '—') + '</b><span>sıra' + (sonK ? ' (' + sonK + '. tur)' : '') + '</span></div>' +
        '<div><b>' + p(g.puan) + '</b><span>puan / ' + oynanan + ' tur</span></div>' +
        '<div><b>' + (yuz == null ? '—' : yuzde(yuz)) + '</b><span>puan yüzdesi</span></div>' +
        (sv != null ? '<div class="vurgulu"><b>' + yuzde(sv) + '</b><span>birincilik şansı</span></div>'
          : '<div><b>' + (g.oyun ? yuzde(g.gal / g.oyun) : '—') + '</b><span>galibiyet yüzdesi</span></div>') +
      '</div>' + (ekDugmeler || '') +
      (g.oyun ? '<div class="gbm" aria-label="' + g.gal + ' galibiyet, ' + g.ber + ' beraberlik, ' + g.mag + ' yenilgi"><span class="g" style="flex:' + (g.gal || 0.0001) + '">' + (g.gal ? g.gal + ' G' : '') + '</span><span class="b" style="flex:' + (g.ber || 0.0001) + '">' + (g.ber ? g.ber + ' B' : '') + '</span><span class="m" style="flex:' + (g.mag || 0.0001) + '">' + (g.mag ? g.mag + ' M' : '') + '</span></div>' +
        '<p class="kucuk gbm-yazi">' + g.gal + ' galibiyet · ' + g.ber + ' beraberlik · ' + g.mag + ' yenilgi</p>' : '') +
      (rakOrt != null || satir ? '<p class="kucuk soluk">' + (rakOrt != null ? 'Rakiplerinin ortalama puanı <b>' + rakOrt.toFixed(2).replace('.', ',') + '</b>' : '') +
        (satir && satir.eb && Hs.olcutler ? (rakOrt != null ? ' · ' : '') + Hs.olcutler.map(function (o, i) { return e(Hs.adlar[i]) + ' <b>' + (o === 'SB' ? p2(satir.eb[o]) : p(satir.eb[o])) + '</b>'; }).join(' · ') : '') + '</p>' : '') +
      grafik +
      '<h3 class="kart-bas">Kiminle oynadı</h3>' + (turlar.length ? '<ol class="tur-liste">' + turlar.map(function (n) {
        var x = g.turlar[n];
        if (x.bay) return '<li class="bay"><span class="tn">' + n + '<small>tur</small></span><span class="rk"><b>' + (x.gelmedi ? 'Gelmedi' : 'Bay') + '</b><small>Rakip yok</small></span><span></span><span class="sn">' + (x.puan == null ? '' : p(x.puan) + ' puan') + '</span><span class="tp">' + p(x.toplam) + '</span></li>';
        var r = G[x.rakip], s = x.puan == null ? 'bek' : x.puan === 1 ? 'g' : x.puan === 0.5 ? 'b' : 'm';
        return '<li class="' + s + '"><span class="tn">' + n + '<small>tur</small></span>' +
          '<button type="button" class="sporcu rk" data-ad="' + e(x.rakip) + '"><b>' + e(x.rakip) + '</b><small>' + e(r && r.kulup || '') + (r ? ' · şu an ' + p(r.puan) + ' puan' : '') + (x.masa != null ? ' · masa ' + e(x.masa) : '') + '</small></button>' +
          '<span class="renk-nokta ' + x.renk + '" title="' + e(x.renk === 'sol' ? rk[0] : rk[1]) + '"></span>' +
          '<span class="sn">' + (x.puan == null ? '<em>oynanıyor</em>' : (x.puan === 1 ? 'Kazandı' : x.puan === 0.5 ? 'Berabere' : 'Kaybetti') + (x.oynandi === false ? ' <small>hükmen</small>' : '')) + '</span>' +
          '<span class="tp" title="Bu turdan sonra toplam">' + (x.toplam == null ? '' : p(x.toplam)) + '</span></li>';
      }).join('') + '</ol><p class="kucuk soluk tur-lejant">Sağdaki sayı o turdan sonraki toplam puan. Rakibin adına dokununca onun kartı açılır.</p>' : '<p class="kucuk">Henüz oynadığı tur yok.</p>') +
      (sv != null ? '<p class="kucuk soluk">Birincilik şansı kalan oyunların ' + sans.deneme.toLocaleString('tr-TR') + ' kez rastgele oynatılmasıyla tahmin edilir; kesin sonuç değildir.</p>' : '') +
      '</div>';
  }

  // ------------------------------------------------------------ İlkokul + Ortaokul birleşik
  function birlesik(Hs) {
    if (Hs.birlesikGizli) return '<p class="kucuk aciklama" style="margin-top:2rem">' + e((Hs.birlesikGizli.kademeler || []).join(' + ')) + ' genel ' + e((Hs.birlesikGizli.grupAdi || 'okul').toLocaleLowerCase('tr')) + ' sıralaması bütün oyunlar tamamlanınca yayınlanır.</p>';
    var B = Hs.birlesik; if (!B || !B.liste) return '';
    var gA = B.grupAdi || 'Okul', ol = B.olcutler.map(function (o, i) { return { o: o, ad: B.adlar[i] }; });
    var baslik = B.kademeler.map(function (k) { return k.ad; }).join(' + ') + ' genel ' + gA.toLocaleLowerCase('tr') + ' sıralaması';
    return (B.genelOzel ? '<p class="kucuk aciklama ozel-not">Bu birleşik sıralama henüz yayınlanmadı: yalnız siz görüyorsunuz.</p>' : '') +
      '<p class="sablon-satir" id="birlesik-siralama" style="margin-top:2.5rem">' + e(baslik.toLocaleUpperCase('tr')) + ' |' + (B.tamam ? ' Final |' : ' Sürüyor |') + '</p>' +
      '<div class="tablo-kap"><table class="trn sablon"><thead><tr><th class="sag">Sıra</th><th>' + e(gA) + '</th><th class="sag okulsut">Sporcu</th>' +
      B.kademeler.map(function (k) { return '<th class="sag">' + e(k.ad) + (k.tamam ? '' : ' <span class="kucuk">(sürüyor)</span>') + '</th>'; }).join('') +
      '<th class="sag">Toplam</th>' + ol.map(function (x) { return '<th class="sag okulsut">' + e(x.ad) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      B.liste.map(function (g, j) {
        var es = j && B.liste[j - 1].sira === g.sira;
        return '<tr data-ara="' + e(katla(g.ad)) + '"' + (g.sira <= 3 && !es ? ' class="ilk' + g.sira + '"' : '') + '><td class="sag no">' + madalya(g.sira, es) + '</td><td><b>' + e(g.ad) + '</b></td><td class="sag okulsut">' + e(g.sporcu) + '</td>' +
          B.kademeler.map(function (k, i) { return '<td class="sag">' + (g.oyun[i] != null ? p(g.oyun[i]) : '–') + '</td>'; }).join('') +
          '<td class="sag puan">' + p(g.puan) + '</td>' + ol.map(function (x) { return '<td class="sag okulsut">' + (x.o === 'SB' ? p2(g.eb[x.o]) : p(g.eb[x.o])) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + e(B.kademeler.map(function (k) { return k.ad + ' (' + k.oyun + ' oyun)'; }).join(' ve ')) + ' genel puanları toplanır. Eşitlikte sırasıyla ' + ol.map(function (x) { return e(x.ad); }).join(', ') + ' toplamına bakılır.</p>';
  }

  window.TrnSonuc = { sporcuTablo: sporcuTablo, eslendirme: eslendirme, sporcuKarti: sporcuKarti, birlesik: birlesik, madalya: madalya,
    gecmis: gecmis, birincilikSansi: birincilikSansi, coz: coz };
})();
