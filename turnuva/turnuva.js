/* Turnuva sonuçları: liste ve turnuva sayfası.
   Veri: VERI adresindeki liste.json + t/<id>.json (yönetim sayfası yazar).
   Turnuva.ciz(kap, T) yönetim sayfasındaki önizlemede de kullanılır. */
(function () {
  'use strict';
  var yerel = /^(localhost|127\.0\.0\.1|)$/.test(location.hostname);
  var VERI = window.TURNUVA_VERI || (yerel ? location.origin + '/turnuva/_veri/' : 'https://alibaklaea.github.io/turnuva-veri/');
  var YENILE_SN = 60;

  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var katla = function (s) {
    return String(s || '').toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/[çğıöşü]/g, function (c) { return { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u' }[c]; });
  };
  // 12.5 -> "12½", 10.75 -> "10,75"
  function p(n) {
    if (n == null || n === '') return '';
    if (typeof n !== 'number') return e(n);
    if (Math.abs(n * 2 - Math.round(n * 2)) < 1e-9) { var t = Math.floor(n), y = n - t > 0.25; return (t || !y ? t : '') + (y ? '½' : ''); }
    return n.toFixed(2).replace('.', ',');
  }
  // ad soyad yazımı: Swiss Manager "Demİr" gibi büyük İ bırakabiliyor
  function ad(s) {
    return String(s || '').split(' ').map(function (k) {
      if (!k) return k;
      return k.charAt(0).toLocaleUpperCase('tr') + k.slice(1).toLocaleLowerCase('tr').replace(/i̇/g, 'i');
    }).join(' ');
  }
  function sonucYaz(s) {
    var m = String(s || '').match(/^(1|0|½|\+|-)-(1|0|½|\+|-)$/);
    return m ? e(m[1].replace('-', '−') + ' – ' + m[2].replace('-', '−')) : e(s);
  }

  function zaman(iso) {
    if (!iso) return '';
    var d = new Date(iso), b = new Date();
    var saat = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === b.toDateString() ? 'bugün ' + saat : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' ' + saat;
  }

  function turNolari(T) { return Object.keys(T.turlar || {}).map(Number).sort(function (a, b) { return a - b; }); }
  function sonTur(T) { var L = turNolari(T); return L.length ? L[L.length - 1] : 0; }

  function durumYazi(T) {
    if (T.durum === 'bitti') return 'Tamamlandı';
    var n = sonTur(T), t = n && T.turlar[n];
    if (!n) return 'Başlamadı';
    return n + '. tur ' + (t.sonucluMasa >= t.masalar.length ? 'bitti' : 'oynanıyor');
  }

  // ------------------------------------------------------------ okul sıralaması
  function sutunBul(S, re) { for (var i = 0; i < S.sutunlar.length; i++) if (re.test(S.sutunlar[i])) return i; return -1; }
  function okullar(T) {
    var S = T.siralama; if (!S) return [];
    var bh = sutunBul(S, /^BH(\/C1)?$|buchholz.*1|^BH1$/i), sb = sutunBul(S, /^SB$|sonneborn/i), bhs = sutunBul(S, /^BHs$|^BH$|sum/i);
    if (bhs === bh) bhs = -1;
    var gruplar = {};
    S.satirlar.forEach(function (r) {
      var k = (r.kulup || '').trim() || '—';
      (gruplar[k] = gruplar[k] || []).push(r);
    });
    var N = +T.okulEnIyi || 0;
    var deger = function (r, i) { return i >= 0 && typeof r.ek[i] === 'number' ? r.ek[i] : 0; };
    var L = Object.keys(gruplar).map(function (k) {
      var hepsi = gruplar[k].slice().sort(function (a, b) { return (a.sira || 999) - (b.sira || 999); });
      var say = N ? hepsi.slice(0, N) : hepsi;
      var top = function (f) { return say.reduce(function (s, r) { return s + f(r); }, 0); };
      return { okul: k, sporcu: hepsi.length, sayilan: say.length, puan: top(function (r) { return r.puan || 0; }),
               bh: top(function (r) { return deger(r, bh); }), sb: top(function (r) { return deger(r, sb); }), bhs: top(function (r) { return deger(r, bhs); }),
               adlar: say.map(function (r) { return r.ad; }) };
    });
    L.sort(function (a, b) { return b.puan - a.puan || b.bh - a.bh || b.sb - a.sb || b.bhs - a.bhs || a.okul.localeCompare(b.okul, 'tr'); });
    L.forEach(function (o, i) {
      var o2 = L[i - 1];
      o.sira = o2 && o2.puan === o.puan && o2.bh === o.bh && o2.sb === o.sb && o2.bhs === o.bhs ? o2.sira : i + 1;
    });
    L.sutunlar = { bh: bh >= 0, sb: sb >= 0, bhs: bhs >= 0 };
    return L;
  }

  // ------------------------------------------------------------ sporcu dökümü
  function sporcuTurlari(T, isim) {
    var L = [];
    turNolari(T).forEach(function (n) {
      var t = T.turlar[n];
      t.masalar.forEach(function (m) {
        var solMu = m.sol.ad === isim, sagMu = m.sag.ad === isim;
        if (!solMu && !sagMu) return;
        var s = m.sonuc ? (m.sonuc.split('-')[solMu ? 0 : 1] || '') : '';
        if (m.sonuc === '+--' || m.sonuc === '+-') s = solMu ? '+' : '–';
        if (m.sonuc === '--+' || m.sonuc === '-+') s = solMu ? '–' : '+';
        L.push({ tur: n, masa: m.masa, renk: solMu ? t.solEtiket : t.sagEtiket, rakip: solMu ? m.sag : m.sol, sonuc: s });
      });
      t.bay.forEach(function (b) { if (b.ad === isim) L.push({ tur: n, bay: true, sonuc: (b.sonuc || '').replace(/-+$/, '') }); });
    });
    return L;
  }

  // ------------------------------------------------------------ çizim
  function tabloSiralama(T) {
    var S = T.siralama;
    if (!S) return '<p class="kucuk">Sıralama henüz yüklenmedi.</p>';
    var gizle = /^(Res\.?|FED|WIN.*)$/i;
    var ek = S.sutunlar.map(function (s, i) { return { s: s, i: i }; }).filter(function (x) { return !gizle.test(x.s); });
    var ust = '<tr><th class="sag">Sıra</th><th>Sporcu</th><th class="okulsut">Okul / Kulüp</th><th class="sag">Puan</th>' +
      ek.map(function (x) { return '<th class="sag">' + e(x.s) + '</th>'; }).join('') + '</tr>';
    var govde = S.satirlar.map(function (r, j) {
      var es = j && S.satirlar[j - 1].sira === r.sira;
      return '<tr data-ara="' + e(katla(r.ad + ' ' + r.kulup)) + '"' + (r.sira <= 3 && !es ? ' class="ilk' + r.sira + '"' : '') + '>' +
        '<td class="sag no">' + (es ? '' : e(r.sira)) + '</td>' +
        '<td><button class="sporcu" data-ad="' + e(r.ad) + '">' + e(ad(r.ad)) + '</button><span class="okul-mobil">' + e(r.kulup) + '</span></td>' +
        '<td class="okulsut">' + e(r.kulup) + '</td><td class="sag puan">' + p(r.puan) + '</td>' +
        ek.map(function (x) { return '<td class="sag">' + p(r.ek[x.i]) + '</td>'; }).join('') + '</tr>';
    }).join('');
    var bas = S.final ? 'Final sıralaması' : (S.no ? S.no + '. tur sonrası sıralama' : 'Sıralama');
    return '<p class="tablo-bas">' + bas + '</p><div class="tablo-kap"><table class="trn"><thead>' + ust + '</thead><tbody>' + govde + '</tbody></table></div>' +
      '<p class="kucuk aciklama">Eşitlik bozma: ' + ek.map(function (x) { return e(x.s); }).join(' → ') + '. Ada dokununca sporcunun bütün turları açılır.</p>';
  }

  // ------------------------------------------------------------ program (Turnuva Paylaş) hesapları
  function hesapTurlari(T) { return Object.keys((T.hesap || {}).grup || {}).map(Number).sort(function (a, b) { return a - b; }); }
  function sonSporcu(T) {
    var S = (T.hesap || {}).sporcu || {}, L = Object.keys(S).map(Number);
    return L.length ? S[Math.max.apply(null, L)] : null;
  }
  function tabloHesap(T, d) {
    var Hs = T.hesap, turlar = hesapTurlari(T);
    if (!turlar.length) return '<p class="kucuk">Sıralama ilk tur sonuçları gelince yayınlanır.</p>';
    if (!d.srTur || turlar.indexOf(d.srTur) < 0) d.srTur = turlar[turlar.length - 1];
    var k = d.srTur, ol = Hs.olcutler.map(function (o, i) { return { o: o, ad: Hs.adlar[i] }; });
    var grupOl = ol.filter(function (x) { return x.o !== 'AM' && x.o !== 'G'; });
    var il = Hs.tip === 'il', h = '';
    h += '<div class="turlar" role="group" aria-label="Tur seç">' + turlar.map(function (n) {
      return '<button data-srtur="' + n + '"' + (n === k ? ' aria-pressed="true"' : '') + '>' + n + '. tur sonrası</button>'; }).join('') + '</div>';
    var L = Hs.sporcu[k];
    if (L) {
      h += '<p class="tablo-bas">' + (T.durum === 'bitti' && k === turlar[turlar.length - 1] ? 'Final sıralaması' : k + '. tur sonrası sporcu sıralaması') + '</p>' +
        '<div class="tablo-kap"><table class="trn"><thead><tr><th class="sag">Sıra</th><th>Sporcu</th><th class="okulsut">Okul</th>' + (il ? '<th class="okulsut">İlçe</th>' : '') +
        '<th class="sag">Puan</th>' + ol.map(function (x) { return '<th class="sag">' + e(x.ad) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        L.map(function (r, j) {
          var es = j && L[j - 1].sira === r.sira;
          return '<tr data-ara="' + e(katla(r.ad + ' ' + r.kulup + ' ' + (r.ilce || ''))) + '"' + (r.sira <= 3 && !es ? ' class="ilk' + r.sira + '"' : '') + '>' +
            '<td class="sag no">' + (es ? '' : r.sira) + '</td><td><button class="sporcu" data-ad="' + e(r.ad) + '">' + e(ad(r.ad)) + '</button><span class="okul-mobil">' + e(r.kulup) + (il && r.ilce ? ' · ' + e(r.ilce) : '') + '</span></td>' +
            '<td class="okulsut">' + e(r.kulup) + '</td>' + (il ? '<td class="okulsut">' + e(r.ilce || '') + '</td>' : '') + '<td class="sag puan">' + p(r.puan) + '</td>' +
            ol.map(function (x) { return '<td class="sag">' + p(r.eb[x.o]) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="kucuk aciklama">Eşitlik bozma: ' + ol.map(function (x) { return e(x.ad); }).join(' → ') + '. Ada dokununca sporcunun bütün turları açılır.</p>';
    } else {
      h += '<p class="kucuk aciklama" style="margin-bottom:1.5rem">Sporcu sıralaması ' + (Hs.ilkSporcuTuru || 3) + '. turdan sonra yayınlanır.</p>';
    }
    var G = Hs.grup[k] || [];
    h += '<p class="tablo-bas" style="margin-top:2.5rem">' + e(Hs.grupAdi) + ' sıralaması · ' + k + '. tur sonrası</p>' +
      '<div class="tablo-kap"><table class="trn"><thead><tr><th class="sag">Sıra</th><th>' + e(Hs.grupAdi) + '</th><th class="sag">Sporcu</th><th class="sag">Toplam puan</th>' +
      grupOl.map(function (x) { return '<th class="sag okulsut">' + e(x.ad) + '</th>'; }).join('') + '<th class="sag okulsut">Ortalama</th></tr></thead><tbody>' +
      G.map(function (g, j) {
        var es = j && G[j - 1].sira === g.sira;
        return '<tr data-ara="' + e(katla(g.ad + ' ' + g.adlar.join(' '))) + '"' + (g.sira <= 3 && !es ? ' class="ilk' + g.sira + '"' : '') + '>' +
          '<td class="sag no">' + (es ? '' : g.sira) + '</td><td>' + e(g.ad) + '<span class="okul-mobil" style="display:block">' + e(g.adlar.map(ad).join(', ')) + '</span></td>' +
          '<td class="sag">' + g.sporcu + (g.sayilan < g.sporcu ? ' <span class="kucuk">(' + g.sayilan + ' sayıldı)</span>' : '') + '</td><td class="sag puan">' + p(g.puan) + '</td>' +
          grupOl.map(function (x) { return '<td class="sag okulsut">' + p(g.eb[x.o]) + '</td>'; }).join('') + '<td class="sag okulsut">' + p(g.ortalama) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + (T.okulEnIyi ? 'Her ' + (il ? 'ilçeden' : 'okuldan') + ' en iyi ' + T.okulEnIyi + ' sporcunun puanı sayılır. ' : 'Bütün sporcuların puanı toplanır. ') +
      'Eşitlikte sırasıyla ' + grupOl.map(function (x) { return e(x.ad); }).join(', ') + ' toplamına bakılır.</p>';
    return h;
  }

  function tabloTur(T, n) {
    var t = T.turlar[n]; if (!t) return '<p class="kucuk">Bu tur yüklenmedi.</p>';
    var govde = t.masalar.map(function (m) {
      var k = String(m.sonuc || '');
      var kaz = /^1-0|^\+-/.test(k) ? 'sol' : /^0-1|^-\+/.test(k) ? 'sag' : '';
      return '<tr data-ara="' + e(katla(m.sol.ad + ' ' + m.sag.ad)) + '">' +
        '<td class="sag no">' + e(m.masa == null ? '' : m.masa) + '</td>' +
        '<td class="sag kucuk">' + p(m.sol.puan) + '</td>' +
        '<td class="sag' + (kaz === 'sol' ? ' kazanan' : '') + '"><button class="sporcu" data-ad="' + e(m.sol.ad) + '">' + e(ad(m.sol.ad)) + '</button></td>' +
        '<td class="orta sonuc">' + (k ? sonucYaz(k) : '<span class="bekliyor">oynanıyor</span>') + '</td>' +
        '<td' + (kaz === 'sag' ? ' class="kazanan"' : '') + '><button class="sporcu" data-ad="' + e(m.sag.ad) + '">' + e(ad(m.sag.ad)) + '</button></td>' +
        '<td class="kucuk">' + p(m.sag.puan) + '</td></tr>';
    }).join('');
    var bay = t.bay.map(function (b) {
      return '<tr data-ara="' + e(katla(b.ad)) + '"><td></td><td class="sag kucuk">' + p(b.puan) + '</td><td class="sag"><button class="sporcu" data-ad="' + e(b.ad) + '">' + e(ad(b.ad)) + '</button></td>' +
        '<td class="orta sonuc">' + e((b.sonuc || '').replace(/-+$/, '') || '') + '</td><td class="kucuk" colspan="2">' + (/^0/.test(b.sonuc || '') ? 'oynamadı' : 'bay (tur atladı)') + '</td></tr>';
    }).join('');
    return '<div class="tablo-kap"><table class="trn tur"><thead><tr><th class="sag">Masa</th><th class="sag">P</th><th class="sag">' + e(t.solEtiket) +
      '</th><th class="orta">Sonuç</th><th>' + e(t.sagEtiket) + '</th><th>P</th></tr></thead><tbody>' + govde + bay + '</tbody></table></div>';
  }

  function tabloOkul(T) {
    var L = okullar(T);
    if (!L.length) return '<p class="kucuk">Okul sıralaması, sporcu sıralaması yüklenince kendiliğinden hesaplanır.</p>';
    var c = L.sutunlar;
    var N = +T.okulEnIyi || 0;
    var govde = L.map(function (o, j) {
      var es = j && L[j - 1].sira === o.sira;
      return '<tr data-ara="' + e(katla(o.okul + ' ' + o.adlar.join(' '))) + '"' + (o.sira <= 3 && !es ? ' class="ilk' + o.sira + '"' : '') + '>' +
        '<td class="sag no">' + (es ? '' : o.sira) + '</td><td>' + e(o.okul) + '<span class="okul-mobil">' + e(o.adlar.map(ad).join(', ')) + '</span></td>' +
        '<td class="sag">' + o.sporcu + (N && o.sayilan < o.sporcu ? ' <span class="kucuk">(' + o.sayilan + ' sayıldı)</span>' : '') + '</td>' +
        '<td class="sag puan">' + p(o.puan) + '</td>' +
        (c.bh ? '<td class="sag">' + p(o.bh) + '</td>' : '') + (c.sb ? '<td class="sag">' + p(o.sb) + '</td>' : '') + (c.bhs ? '<td class="sag">' + p(o.bhs) + '</td>' : '') +
        '<td class="sag">' + p(Math.round(o.puan / o.sayilan * 100) / 100) + '</td></tr>';
    }).join('');
    return '<div class="tablo-kap"><table class="trn"><thead><tr><th class="sag">Sıra</th><th>Okul / Kulüp</th><th class="sag">Sporcu</th><th class="sag">Toplam puan</th>' +
      (c.bh ? '<th class="sag">BH</th>' : '') + (c.sb ? '<th class="sag">SB</th>' : '') + (c.bhs ? '<th class="sag">BHs</th>' : '') + '<th class="sag">Ortalama</th></tr></thead><tbody>' + govde + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + (N ? 'Her okuldan en iyi ' + N + ' sporcunun puanı sayılır. ' : 'Okulun bütün sporcularının puanı toplanır. ') +
      'Eşitlikte sırasıyla toplam BH, SB ve BHs bakılır.</p>';
  }

  function tabloListe(T) {
    var L = (T.sporcular && T.sporcular.length) ? T.sporcular : (T.siralama ? T.siralama.satirlar.slice().sort(function (a, b) { return (a.no || 0) - (b.no || 0); }) : []);
    if (!L.length) return '<p class="kucuk">Başlangıç listesi yüklenmedi.</p>';
    return '<div class="tablo-kap"><table class="trn"><thead><tr><th class="sag">No</th><th>Sporcu</th><th>Okul / Kulüp</th></tr></thead><tbody>' +
      L.map(function (s) { return '<tr data-ara="' + e(katla(s.ad + ' ' + s.kulup)) + '"><td class="sag no">' + e(s.no == null ? '' : s.no) + '</td><td><button class="sporcu" data-ad="' + e(s.ad) + '">' + e(ad(s.ad)) + '</button></td><td>' + e(s.kulup) + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }

  function sporcuPenceresi(T, isim) {
    var L = sporcuTurlari(T, isim);
    var sonL = sonSporcu(T) || (T.siralama && T.siralama.satirlar);
    var r = sonL && sonL.find(function (x) { return x.ad === isim; });
    var s = (T.sporcular || []).find(function (x) { return x.ad === isim; }) || r || {};
    var satir = L.map(function (x) {
      if (x.bay) return '<tr><td class="sag no">' + x.tur + '</td><td colspan="3" class="kucuk">Bay (tur atladı)</td><td class="orta sonuc">' + e(x.sonuc) + '</td></tr>';
      return '<tr><td class="sag no">' + x.tur + '</td><td class="kucuk">' + e(x.renk) + '</td><td>' + e(ad(x.rakip.ad)) + '</td><td class="kucuk">' + p(x.rakip.puan) + '</td><td class="orta sonuc">' + (x.sonuc ? e(x.sonuc) : '<span class="bekliyor">oynanıyor</span>') + '</td></tr>';
    }).join('');
    return '<div class="pencere-ic" role="dialog" aria-modal="true" aria-label="' + e(ad(isim)) + '">' +
      '<button class="kapat" aria-label="Kapat">×</button>' +
      '<p class="etiket">' + e(s.kulup || '') + '</p><h2>' + e(ad(isim)) + '</h2>' +
      (r ? '<p class="ozet"><span><b>' + e(r.sira) + '.</b> sıra</span><span><b>' + p(r.puan) + '</b> puan</span>' + (s.no ? '<span>Başlangıç no <b>' + e(s.no) + '</b></span>' : '') + '</p>' : '') +
      (L.length ? '<div class="tablo-kap"><table class="trn dar"><thead><tr><th class="sag">Tur</th><th>Renk</th><th>Rakip</th><th>P</th><th class="orta">Sonuç</th></tr></thead><tbody>' + satir + '</tbody></table></div>'
        : '<p class="kucuk">Tur bilgisi yok.</p>') + '</div>';
  }

  // Bir turnuvanın tamamını kap içine çizer. sekme: 'siralama' | 'tur' | 'okul' | 'liste'
  function ciz(kap, T, durum) {
    durum = durum || kap._durum || {};
    var turlar = turNolari(T);
    if (!durum.sekme) durum.sekme = (T.hesap ? hesapTurlari(T).length : T.siralama) ? 'siralama' : (turlar.length ? 'tur' : 'liste');
    if (!durum.tur || !T.turlar[durum.tur]) durum.tur = turlar[turlar.length - 1];
    kap._durum = durum; kap._T = T;
    var k = T.kunye || {};
    var kunye = [k.tarih, k.sehir, k.organizator].filter(Boolean).map(e).join(' · ');
    var sek = T.hesap ? [['siralama', 'Sıralama'], ['tur', 'Turlar'], ['liste', 'Başlangıç listesi']]
      : [['siralama', 'Sıralama'], ['tur', 'Turlar'], ['okul', 'Okullar'], ['liste', 'Başlangıç listesi']];
    if (T.hesap && durum.sekme === 'okul') durum.sekme = 'siralama';
    var ic = durum.sekme === 'siralama' ? (T.hesap ? tabloHesap(T, durum) : tabloSiralama(T)) : durum.sekme === 'okul' ? tabloOkul(T) : durum.sekme === 'liste' ? tabloListe(T)
      : (turlar.length ? '<div class="turlar" role="group" aria-label="Tur seç">' + turlar.map(function (n) {
          return '<button data-tur="' + n + '"' + (n === durum.tur ? ' aria-pressed="true"' : '') + '>' + n + '. tur</button>';
        }).join('') + '</div>' + tabloTur(T, durum.tur) : '<p class="kucuk">Henüz tur yüklenmedi.</p>');

    kap.innerHTML =
      '<header class="trn-bas">' +
        (T.kategori ? '<p class="etiket">' + e(T.etkinlik) + '</p>' : '') +
        '<h1>' + e(T.kategori || T.etkinlik) + '</h1>' +
        '<p class="trn-kunye">' + kunye + '</p>' +
        '<p class="trn-durum"><span class="rozet ' + (T.durum === 'bitti' ? 'bitti' : 'canli') + '">' + e(durumYazi(T)) + '</span>' +
          (T.guncelleme ? '<span class="kucuk">Son güncelleme ' + e(zaman(T.guncelleme)) + '</span>' : '') + '</p>' +
      '</header>' +
      '<div class="sekmeler" role="tablist">' + sek.map(function (s) {
        return '<button role="tab" data-sekme="' + s[0] + '" aria-selected="' + (durum.sekme === s[0]) + '">' + s[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="arac"><label class="ara"><span class="gizli-metin">Ara</span><input type="search" placeholder="Sporcu ya da okul ara" value="' + e(durum.ara || '') + '"></label>' +
        '<button class="dugme cizgili yazdir" type="button">Yazdır</button></div>' +
      '<div class="trn-govde">' + ic + '</div>' +
      '<p class="kucuk ara-bos" hidden>Aramaya uyan kayıt yok. Başka bir sekmeye ya da tura bakın.</p>' +
      '<div class="pencere" hidden></div>';
    suz(kap);
  }

  function suz(kap) {
    var q = katla((kap._durum.ara || '').trim());
    var gorunen = 0;
    kap.querySelectorAll('tbody tr[data-ara]').forEach(function (tr) { tr.hidden = !!q && tr.getAttribute('data-ara').indexOf(q) < 0; if (!tr.hidden) gorunen++; });
    var bos = kap.querySelector('.ara-bos');
    if (bos) bos.hidden = !q || gorunen > 0;
  }

  function baglaOlaylar(kap) {
    if (kap._bagli) return; kap._bagli = true;
    kap.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || !kap._T) return;
      var d = kap._durum;
      if (b.dataset.sekme) { d.sekme = b.dataset.sekme; ciz(kap, kap._T, d); }
      else if (b.dataset.tur) { d.tur = +b.dataset.tur; ciz(kap, kap._T, d); }
      else if (b.dataset.srtur) { d.srTur = +b.dataset.srtur; ciz(kap, kap._T, d); }
      else if (b.classList.contains('yazdir')) window.print();
      else if (b.classList.contains('sporcu')) {
        var pen = kap.querySelector('.pencere');
        pen.innerHTML = sporcuPenceresi(kap._T, b.dataset.ad); pen.hidden = false; document.body.classList.add('pencere-acik');
        pen.querySelector('.kapat').focus();
      } else if (b.classList.contains('kapat')) kapat(kap);
    });
    kap.addEventListener('click', function (ev) { if (ev.target.classList && ev.target.classList.contains('pencere')) kapat(kap); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') kapat(kap); });
    kap.addEventListener('input', function (ev) { if (ev.target.type === 'search') { kap._durum.ara = ev.target.value; suz(kap); } });
  }
  function kapat(kap) { var pen = kap.querySelector('.pencere'); if (pen && !pen.hidden) { pen.hidden = true; document.body.classList.remove('pencere-acik'); } }

  // ------------------------------------------------------------ liste sayfası
  function listeCiz(kap, L) {
    L = L.filter(function (t) { return !t.gizli; });
    if (!L.length) { kap.innerHTML = '<header class="trn-bas"><p class="etiket">Turnuvalar</p><h1>Turnuva sonuçları</h1><p class="lede">Yayımlanmış turnuva henüz yok.</p></header>'; return; }
    var gruplar = [], dizin = {};
    L.slice().sort(function (a, b) { return (b.guncelleme || '').localeCompare(a.guncelleme || ''); }).forEach(function (t) {
      var k = t.etkinlik || t.kategori;
      if (!dizin[k]) { dizin[k] = { ad: k, kunye: t.kunye || {}, turnuvalar: [] }; gruplar.push(dizin[k]); }
      dizin[k].turnuvalar.push(t);
    });
    kap.innerHTML = '<header class="trn-bas"><p class="etiket">Turnuvalar</p><h1>Turnuva sonuçları</h1>' +
      '<p class="lede">Sıralamalar, tur eşlendirmeleri ve okul sıralamaları. Süren turnuvalarda sayfa kendiliğinden yenilenir.</p></header>' +
      gruplar.map(function (g) {
        var k = g.kunye;
        return '<section class="etkinlik"><div class="etkinlik-bas"><h2>' + e(g.ad) + '</h2><p class="kucuk">' + [k.tarih, k.sehir].filter(Boolean).map(e).join(' · ') + '</p></div>' +
          '<ul class="kategori">' + g.turnuvalar.sort(function (a, b) { return (a.kategori || '').localeCompare(b.kategori || '', 'tr'); }).map(function (t) {
            return '<li><a href="?t=' + encodeURIComponent(t.id) + '"><span class="kat-ad">' + e(t.kategori || t.etkinlik) + '</span>' +
              '<span class="kucuk">' + (t.sporcu ? t.sporcu + ' sporcu' : '') + '</span>' +
              '<span class="rozet ' + (t.durum === 'bitti' ? 'bitti' : 'canli') + '">' + e(t.durumYazi || '') + '</span></a></li>';
          }).join('') + '</ul></section>';
      }).join('');
  }

  function getir(yol) {
    return fetch(VERI + yol + (yol.indexOf('?') < 0 ? '?' : '&') + 'v=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  function baslat() {
    var kap = document.getElementById('turnuva'); if (!kap) return;
    var id = new URLSearchParams(location.search).get('t');
    baglaOlaylar(kap);
    var hata = function () { kap.innerHTML = '<header class="trn-bas"><h1>Sonuçlara ulaşılamadı</h1><p class="lede">Bağlantınızı denetleyip sayfayı yenileyin.</p><p><a class="ok" href="./">Bütün turnuvalar</a></p></header>'; };
    if (!id) {
      getir('liste.json').then(function (L) { listeCiz(kap, L); }).catch(hata);
      return;
    }
    var yukle = function (ilk) {
      return getir('t/' + encodeURIComponent(id) + '.json').then(function (T) {
        if (!ilk && kap._T && kap._T.guncelleme === T.guncelleme) return T;
        document.title = (T.kategori || T.etkinlik) + ' · Turnuva sonuçları';
        var pen = kap.querySelector('.pencere'); var acik = pen && !pen.hidden;
        if (!acik) ciz(kap, T, kap._durum ? Object.assign({}, kap._durum, { tur: ilk ? null : kap._durum.tur, srTur: ilk ? null : kap._durum.srTur }) : null);
        return T;
      });
    };
    yukle(true).then(function (T) {
      var geri = document.getElementById('geri'); if (geri) geri.hidden = false;
      if (T.durum !== 'bitti') setInterval(function () { if (!document.hidden) yukle(false).catch(function () {}); }, YENILE_SN * 1000);
    }).catch(function () {
      kap.innerHTML = '<header class="trn-bas"><h1>Turnuva bulunamadı</h1><p class="lede">Bağlantı eski olabilir.</p><p><a class="ok" href="./">Bütün turnuvalar</a></p></header>';
    });
  }

  window.Turnuva = { ciz: ciz, bagla: baglaOlaylar, durumYazi: durumYazi, okullar: okullar, sonTur: sonTur, VERI: VERI };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
