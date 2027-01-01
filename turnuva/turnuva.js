/* Turnuva sonuçları: liste ve turnuva sayfası.
   Veri iki yerden okunur, hangisi yeniyse o gösterilir:
     CANLI: aracı sunucunun canlı deposu. Onaylanan sonuç anında buradadır; turnuva sayfası "bekleyen bağlantı" ile
            yeni sonuç gelene kadar bekler, gelince hemen çizer. Günlük izleme sınırı dolarsa o gün kullanılmaz.
     VERI : GitHub sayfası (liste.json + t/<id>.json). Yayından 30-45 sn sonra güncellenir; her zaman yedek.
   Turnuva.ciz(kap, T) yönetim sayfasındaki önizlemede de kullanılır. */
(function () {
  'use strict';
  var yerel = /^(localhost|127\.0\.0\.1|)$/.test(location.hostname);
  var VERI = window.TURNUVA_VERI || (yerel ? location.origin + '/turnuva/_veri/' : 'https://alibaklaea.github.io/turnuva-veri/');
  var CANLI = window.TURNUVA_CANLI != null ? window.TURNUVA_CANLI : (yerel ? '' : 'https://turnuva-paylas.turnuvasonuc.workers.dev/veri/');
  if (/ISCI_ALT_ALAN/.test(CANLI)) CANLI = '';   // aracı sunucu kurulmadan önce yalnız GitHub
  var YENILE_SN = 15;
  function canliAcik() { try { return !!CANLI && +(localStorage.getItem('trn:canliKapali') || 0) < Date.now(); } catch (x) { return !!CANLI; } }
  function canliKapat() {   // izleme sınırı doldu: gün (UTC) bitene kadar yalnız GitHub
    var g = new Date(); g.setUTCHours(24, 0, 0, 0);
    try { localStorage.setItem('trn:canliKapali', String(g.getTime())); } catch (x) { /* yer yok */ }
  }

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
  // SB ve ortalama hep iki ondalık: "9,50"
  function p2(n) { return typeof n === 'number' ? n.toFixed(2).replace('.', ',') : p(n); }
  var IKINCIL = { AM: 1, G: 1 };   // dar ekranda gizlenen ölçütler (sporcu penceresinde görünür)
  // ad soyad Swiss Manager'da nasıl yazıldıysa öyle gösterilir (büyük/küçük harf değiştirilmez)
  function ad(s) { return String(s == null ? '' : s); }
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
    if (T.hesap && n) {
      var tt = T.hesap.tamamTur || 0;
      return tt >= n ? n + '. tur bitti' : n + '. tur oynanıyor';
    }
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
        var rk = String((solMu ? t.solEtiket : t.sagEtiket) || '').replace(/^white$/i, 'Beyaz').replace(/^black$/i, 'Siyah');
        L.push({ tur: n, masa: m.masa, renk: rk, rakip: solMu ? m.sag : m.sol, sonuc: s });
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
  function hesapTurlari(T) {   // okul sıralaması gizliyken (grupGizli) turlar sporcu sıralamasından gelir
    var H = T.hesap || {}, k = Object.keys(H.grup || {}).concat(Object.keys(H.grupGizli ? H.sporcu || {} : {}));
    if (H.grupGizli) for (var i = 1; i <= (+H.tamamTur || 0); i++) k.push(i);
    return k.map(Number).filter(function (x, i, A) { return A.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
  }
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
      return '<button data-srtur="' + n + '" aria-pressed="' + (n === k) + '">' + n + '. tur sonrası</button>'; }).join('') + '</div>';
    var L = Hs.sporcu[k];
    if (L && window.TrnSonuc) {
      h += '<p class="sablon-satir">' + (T.durum === 'bitti' && k === turlar[turlar.length - 1] ? 'FİNAL SIRALAMASI' : 'SIRALAMA | ' + k + '. Tur sonrası') + ' |</p>' + TrnSonuc.sporcuTablo(T, k) +
        '<p class="kucuk aciklama">Eşitlik bozma: ' + ol.map(function (x) { return e(x.ad); }).join(' → ') + '. Bir sporcuya dokunun: kiminle oynadığı, sonuçları ve puan gelişimi açılır. ' +
        '<a href="#grup-siralama" class="in-bag">' + e(Hs.grupAdi) + ' sıralamasına in ↓</a></p>';
    } else if (L) {
      var gE = grupEtiketi(T);
      h += '<p class="sablon-satir">' + (T.durum === 'bitti' && k === turlar[turlar.length - 1] ? 'FİNAL SIRALAMASI' : 'SIRALAMA | ' + k + '. Tur sonrası') + ' |</p>' +
        '<div class="tablo-kap"><table class="trn sablon"><thead><tr><th class="sag">Sıra</th><th>Soyadı, adı</th><th class="okulsut">' + e(gE) + '</th>' + (il ? '<th class="okulsut">İlçe</th>' : '') +
        '<th class="sag">Puan</th>' + ol.map(function (x) { return '<th class="sag' + (IKINCIL[x.o] ? ' ikincil' : '') + '">' + e(x.ad) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        L.map(function (r, j) {
          var es = j && L[j - 1].sira === r.sira;
          return '<tr data-ara="' + e(katla(r.ad + ' ' + r.kulup + ' ' + (r.ilce || ''))) + '"' + (r.sira <= 3 && !es ? ' class="ilk' + r.sira + '"' : '') + '>' +
            '<td class="sag no">' + (es ? '' : e(r.sira)) + '</td><td><button class="sporcu" data-ad="' + e(r.ad) + '">' + e(r.ad) + '</button><span class="okul-mobil">' + e(r.kulup) + (il && r.ilce ? ' · ' + e(r.ilce) : '') + '</span></td>' +
            '<td class="okulsut">' + e(r.kulup) + '</td>' + (il ? '<td class="okulsut">' + e(r.ilce || '') + '</td>' : '') + '<td class="sag puan">' + p(r.puan) + '</td>' +
            ol.map(function (x) { return '<td class="sag' + (IKINCIL[x.o] ? ' ikincil' : '') + '">' + (x.o === 'SB' ? p2(r.eb[x.o]) : p(r.eb[x.o])) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="kucuk aciklama">Eşitlik bozma: ' + ol.map(function (x) { return e(x.ad); }).join(' → ') + '. Ada dokununca sporcunun bütün turları açılır. ' +
        '<a href="#grup-siralama" class="in-bag">' + e(Hs.grupAdi) + ' sıralamasına in ↓</a></p>';
    } else {
      h += '<p class="kucuk aciklama" style="margin-bottom:1.5rem">Sporcu sıralaması ' + (Hs.ilkSporcuTuru || 3) + '. turdan sonra yayınlanır.</p>';
    }
    if (Hs.grupGizli) return h + '<p class="kucuk aciklama" id="grup-siralama" style="margin-top:2rem">' + e(Hs.grupAdi) + ' sıralaması turnuva tamamlanınca yayınlanır.</p>' + genelBolum(Hs) + birlesikBolum(Hs);
    var G = Hs.grup[k] || [];
    if (Hs.grupOzel) h += '<p class="kucuk aciklama" style="margin-top:2rem;padding:.6rem .8rem;border-left:3px solid #c9a227;background:#fbf7e8">Bu ' + e(Hs.grupAdi.toLocaleLowerCase('tr')) + ' sıralaması henüz yayınlanmadı: yalnız siz görüyorsunuz. Turnuva tamamlanınca (ya da programda “şimdi paylaş” seçilince) sitede açılır.</p>';
    h += '<p class="sablon-satir" id="grup-siralama" style="margin-top:2.5rem">' + e(Hs.grupAdi.toLocaleUpperCase('tr')) + ' SIRALAMASI | ' + k + '. Tur sonrası |</p>' +
      '<div class="tablo-kap"><table class="trn sablon"><thead><tr><th class="sag">Sıra</th><th>' + e(Hs.grupAdi) + '</th><th class="sag">Sporcu</th><th class="sag">Toplam puan</th>' +
      grupOl.map(function (x) { return '<th class="sag okulsut">' + e(x.ad) + '</th>'; }).join('') + '<th class="sag okulsut">Ortalama</th></tr></thead><tbody>' +
      G.map(function (g, j) {
        var es = j && G[j - 1].sira === g.sira;
        return '<tr data-ara="' + e(katla(g.ad + ' ' + g.adlar.join(' '))) + '"' + (g.sira <= 3 && !es ? ' class="ilk' + g.sira + '"' : '') + '>' +
          '<td class="sag no">' + siraH(g.sira, es) + '</td><td>' + e(g.ad) + '<span class="okul-mobil" style="display:block">' + e(g.adlar.map(ad).join(', ')) + '</span></td>' +
          '<td class="sag">' + e(g.sporcu) + (g.sayilan < g.sporcu ? ' <span class="kucuk">(' + e(g.sayilan) + ' sayıldı)</span>' : '') + '</td><td class="sag puan">' + p(g.puan) + '</td>' +
          grupOl.map(function (x) { return '<td class="sag okulsut">' + (x.o === 'SB' ? p2(g.eb[x.o]) : p(g.eb[x.o])) + '</td>'; }).join('') + '<td class="sag okulsut">' + p2(g.ortalama) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + (T.okulEnIyi ? 'Her ' + (il ? 'ilçeden' : 'okuldan') + ' en iyi ' + e(T.okulEnIyi) + ' sporcunun puanı sayılır. ' : 'Bütün sporcuların puanı toplanır. ') +
      'Eşitlikte sırasıyla ' + grupOl.map(function (x) { return e(x.ad); }).join(', ') + ' toplamına bakılır.</p>';
    return h + genelBolum(Hs) + birlesikBolum(Hs);
  }
  function birlesikBolum(Hs) { return window.TrnSonuc ? TrnSonuc.birlesik(Hs) : ''; }
  function siraH(s, es) { return window.TrnSonuc ? TrnSonuc.madalya(s, es) : (es ? '' : e(s)); }

  // Kademe genel sıralaması: aynı kademedeki bütün oyunların okul / ilçe puanları toplanır (ör. il turnuvasında İlkokul ilçe sıralaması)
  function genelBolum(Hs) {
    if (Hs.genelGizli) return '<p class="kucuk aciklama" style="margin-top:2rem">' + e(Hs.genelGizli.kademe) + ' genel ' + e((Hs.genelGizli.grupAdi || 'okul').toLocaleLowerCase('tr')) + ' sıralaması bütün oyunlar tamamlanınca yayınlanır.</p>';
    var G = Hs.genel; if (!G || !G.liste) return '';
    var gA = G.grupAdi || 'Okul', ol = G.olcutler.map(function (o, i) { return { o: o, ad: G.adlar[i] }; }), h = '';
    if (G.genelOzel) h += '<p class="kucuk aciklama" style="margin-top:2rem;padding:.6rem .8rem;border-left:3px solid #c9a227;background:#fbf7e8">Bu genel sıralama henüz yayınlanmadı: yalnız siz görüyorsunuz. Bütün oyunlar tamamlanınca (ya da programda “şimdi paylaş” seçilince) sitede açılır.</p>';
    h += '<p class="sablon-satir" id="genel-siralama" style="margin-top:2.5rem">' + e((G.kademe + ' genel ' + gA.toLocaleLowerCase('tr') + ' sıralaması').toLocaleUpperCase('tr')) + ' |' + (G.tamam ? ' Final |' : ' Sürüyor |') + '</p>' +
      '<div class="tablo-kap"><table class="trn sablon"><thead><tr><th class="sag">Sıra</th><th>' + e(gA) + '</th><th class="sag">Sporcu</th>' +
      G.oyunlar.map(function (o) { return '<th class="sag okulsut">' + e(o.ad) + (o.bitti ? '' : ' <span class="kucuk">(' + e(o.tur) + '. tur)</span>') + '</th>'; }).join('') +
      '<th class="sag">Toplam puan</th>' + ol.map(function (x) { return '<th class="sag okulsut">' + e(x.ad) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      G.liste.map(function (g, j) {
        var es = j && G.liste[j - 1].sira === g.sira;
        return '<tr data-ara="' + e(katla(g.ad)) + '"' + (g.sira <= 3 && !es ? ' class="ilk' + g.sira + '"' : '') + '><td class="sag no">' + siraH(g.sira, es) + '</td><td>' + e(g.ad) + '</td><td class="sag">' + e(g.sporcu) + '</td>' +
          G.oyunlar.map(function (o, i) { return '<td class="sag okulsut">' + (g.oyun[i] != null ? p(g.oyun[i]) : '–') + '</td>'; }).join('') +
          '<td class="sag puan">' + p(g.puan) + '</td>' + ol.map(function (x) { return '<td class="sag okulsut">' + (x.o === 'SB' ? p2(g.eb[x.o]) : p(g.eb[x.o])) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + e(G.kademe) + ' kategorisindeki ' + G.oyunlar.length + ' oyunun ' + e(gA.toLocaleLowerCase('tr')) + ' puanları toplanır. Eşitlikte sırasıyla ' + ol.map(function (x) { return e(x.ad); }).join(', ') + ' toplamına bakılır.</p>';
    return h;
  }

  // Okul/il sütununun adı: Swiss Manager dosyasındaki başlık (İL ADI, OKUL, KULÜP…) ya da hesap türü
  function grupEtiketi(T) {
    var g = T.grupEtiket || '';
    for (var n in (T.turlar || {})) if (T.turlar[n].grupEtiket) { g = T.turlar[n].grupEtiket; break; }
    return g ? g.toLocaleUpperCase('tr') : (T.hesap && T.hesap.grupAdi ? T.hesap.grupAdi.toLocaleUpperCase('tr') : 'OKUL');
  }
  // Şablon: "8. Türkiye Akıl ve Zeka Oyunları Turnuvası" tablosu — MASA | SOYADI, ADI | İL | PUAN | SONUÇ | PUAN | SOYADI, ADI | İL
  function tabloTur(T, n) {
    var t = T.turlar[n]; if (!t) return '<p class="kucuk">Bu tur yüklenmedi.</p>';
    var okulu = {}; (T.sporcular || []).forEach(function (s) { okulu[s.ad] = s.kulup || ''; });
    var gk = function (x) { return x.kulup || okulu[x.ad] || ''; };
    var gE = grupEtiketi(T);
    var tam = t.masalar.length && t.sonucluMasa >= t.masalar.length;
    var satir = t.baslik ? String(t.baslik).replace(/\s*\|?\s*$/, '') : ((tam ? 'SONUÇ' : 'EŞLENDİRME') + ' | ' + n + '. Tur');
    var sporcu = function (x, kaz, sagMi) {
      return '<td class="' + (sagMi ? '' : '') + (kaz ? 'kazanan' : '') + '"><button class="sporcu" data-ad="' + e(x.ad) + '">' + e(x.ad) + '</button>' +
        '<span class="okul-mobil">' + e(gk(x)) + '</span></td><td class="grupsut">' + e(gk(x)) + '</td>';
    };
    var govde = t.masalar.map(function (m) {
      var k = String(m.sonuc || '');
      var kaz = /^1-0|^\+-/.test(k) ? 'sol' : /^0-1|^-\+/.test(k) ? 'sag' : '';
      return '<tr data-ara="' + e(katla(m.sol.ad + ' ' + m.sag.ad + ' ' + gk(m.sol) + ' ' + gk(m.sag))) + '">' +
        '<td class="orta no">' + e(m.masa == null ? '' : m.masa) + '</td>' +
        sporcu(m.sol, kaz === 'sol') +
        '<td class="orta puansut">' + p(m.sol.puan) + '</td>' +
        '<td class="orta sonuc">' + (k ? sonucYaz(k) : '–') + '</td>' +
        '<td class="orta puansut">' + p(m.sag.puan) + '</td>' +
        sporcu(m.sag, kaz === 'sag', true) + '</tr>';
    }).join('');
    var bay = t.bay.map(function (b) {
      var s = (b.sonuc || '').replace(/-+$/, '');
      return '<tr class="bay" data-ara="' + e(katla(b.ad + ' ' + gk(b))) + '"><td></td>' + sporcu(b, false) +
        '<td class="orta puansut">' + p(b.puan) + '</td><td class="orta sonuc">' + e(s ? s + ' - -' : '- -') + '</td><td class="puansut"></td>' +
        '<td>' + (/^0/.test(b.sonuc || '') ? 'Gelmedi' : 'Tur') + '</td><td class="grupsut"></td></tr>';
    }).join('');
    var kartlar = window.TrnSonuc ? TrnSonuc.eslendirme(T, n) : '';
    return '<p class="sablon-satir">' + e(satir) + ' |</p>' + (kartlar ? '<div class="ekran-yalniz">' + kartlar + '</div>' : '') +
      '<div class="tablo-kap' + (kartlar ? ' yazdir-yalniz' : '') + '"><table class="trn tur sablon"><thead><tr><th class="orta">Masa</th><th>Soyadı, adı</th><th class="grupsut">' + e(gE) + '</th>' +
      '<th class="orta puansut">Puan</th><th class="orta">Sonuç</th><th class="orta puansut">Puan</th><th>Soyadı, adı</th><th class="grupsut">' + e(gE) + '</th></tr></thead><tbody>' +
      govde + bay + '</tbody></table></div>' +
      '<p class="kucuk aciklama">' + (/^(beyaz|siyah)$/i.test(t.solEtiket || '') ? 'Soldaki sporcu ' + e(t.solEtiket.toLocaleLowerCase('tr')) + ', sağdaki ' + e(String(t.sagEtiket).toLocaleLowerCase('tr')) + ' taşlarla oynar. ' : '') +
      'Puan: tur başındaki puan. Ada dokununca sporcunun kartı açılır: kiminle oynadı, sonuçları, puan gelişimi.</p>';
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
    var uyg = document.body.classList.contains('uygulama');   // telefon uygulaması kendi takip düğmelerini koyar
    var dug = uyg ? '' : '<p class="takip-dugmeler"><button class="dugme cizgili takip-et" type="button" data-ad="' + e(isim) + '">' + (takipAl(T) === isim ? '★ Takip ediliyor (bırak)' : '☆ Bu sporcuyu takip et') + '</button>' +
        '<button class="dugme cizgili sporcu-paylas" type="button" data-ad="' + e(isim) + '">Bağlantıyı paylaş</button></p>';
    var kart = window.TrnSonuc && T.turlar && Object.keys(T.turlar).length ? TrnSonuc.sporcuKarti(T, isim, dug) : '';
    if (kart) return kart;
    var L = sporcuTurlari(T, isim);
    var sonL = sonSporcu(T) || (T.siralama && T.siralama.satirlar);
    var r = sonL && sonL.find(function (x) { return x.ad === isim; });
    var s = (T.sporcular || []).find(function (x) { return x.ad === isim; }) || r || {};
    var satir = L.map(function (x) {
      if (x.bay) return '<tr><td class="sag no">' + e(x.tur) + '</td><td colspan="3" class="kucuk">Bay (tur atladı)</td><td class="orta sonuc">' + e(x.sonuc) + '</td></tr>';
      return '<tr><td class="sag no">' + e(x.tur) + '</td><td class="kucuk">' + e(x.renk) + '</td><td>' + e(ad(x.rakip.ad)) + '</td><td class="kucuk">' + p(x.rakip.puan) + '</td><td class="orta sonuc">' + (x.sonuc ? e(x.sonuc) : '<span class="bekliyor">oynanıyor</span>') + '</td></tr>';
    }).join('');
    return '<div class="pencere-ic" role="dialog" aria-modal="true" aria-label="' + e(ad(isim)) + '">' +
      '<button class="kapat" aria-label="Kapat">×</button>' +
      '<p class="etiket">' + e(s.kulup || '') + '</p><h2>' + e(ad(isim)) + '</h2>' +
      dug +
      (r ? '<p class="ozet"><span><b>' + e(r.sira) + '.</b> sıra</span><span><b>' + p(r.puan) + '</b> puan</span>' + (s.no ? '<span>Başlangıç no <b>' + e(s.no) + '</b></span>' : '') + '</p>' : '') +
      (r && r.eb && T.hesap ? '<p class="ozet kucuk">' + T.hesap.olcutler.map(function (o, i) { return '<span>' + e(T.hesap.adlar[i]) + ' <b>' + (o === 'SB' ? p2(r.eb[o]) : p(r.eb[o])) + '</b></span>'; }).join('') + '</p>' : '') +
      (L.length ? '<div class="tablo-kap"><table class="trn dar"><thead><tr><th class="sag">Tur</th><th>Renk</th><th>Rakip</th><th>P</th><th class="orta">Sonuç</th></tr></thead><tbody>' + satir + '</tbody></table></div>'
        : '<p class="kucuk">Tur bilgisi yok.</p>') + '</div>';
  }

  // Veli için takip: seçilen sporcu bu cihazda hatırlanır; sayfanın üstünde "şu an hangi masada, kimle" görünür
  function takipAl(T) { try { return localStorage.getItem('trn:takip:' + T.id) || ''; } catch (h) { return ''; } }
  function takipYaz(T, ad_) { try { if (ad_) localStorage.setItem('trn:takip:' + T.id, ad_); else localStorage.removeItem('trn:takip:' + T.id); } catch (h) { /* */ } }
  function takipKutusu(T) {
    var isim = takipAl(T); if (!isim) return '';
    var turlar = turNolari(T), n = turlar[turlar.length - 1], t = n && T.turlar[n], m = null, bay = false;
    if (t) { m = t.masalar.find(function (x) { return x.sol.ad === isim || x.sag.ad === isim; }); bay = !m && (t.bay || []).some(function (b) { return b.ad === isim; }); }
    var rakip = m ? (m.sol.ad === isim ? m.sag : m.sol) : null;
    var nerede = !t ? 'Eşlendirme henüz yok.' : bay ? n + '. turda bay (tur atladı).' : m ? n + '. tur · <b>' + e(m.masa == null ? '' : m.masa) + '. masa</b> · rakip ' + e(ad(rakip.ad)) + (m.sonuc ? ' · sonuç <b>' + sonucYaz(String(m.sonuc)) + '</b>' : ' · oynanıyor') : n + '. turun eşlendirmesinde yok.';
    return '<div class="takip-kutu"><span class="etiket">Takip ettiğiniz</span><button class="sporcu" data-ad="' + e(isim) + '">' + e(ad(isim)) + '</button><span>' + nerede + '</span></div>';
  }

  // Bir turnuvanın tamamını kap içine çizer. sekme: 'siralama' | 'tur' | 'okul' | 'liste'
  function ciz(kap, T, durum) {
    durum = durum || kap._durum || {};
    var turlar = turNolari(T);
    // Tur sürüyorsa (son turun sonuçları eksik) sayfa o turun eşlendirmesiyle açılır: veli önce "kimle, hangi masada" bakar
    var sonT = turlar.length && T.turlar[turlar[turlar.length - 1]];
    var surenTur = T.durum !== 'bitti' && sonT && sonT.sonucluMasa < sonT.masalar.length;
    if (!durum.sekme) durum.sekme = surenTur ? 'tur' : (T.hesap ? hesapTurlari(T).length : T.siralama) ? 'siralama' : (turlar.length ? 'tur' : 'liste');
    if (!durum.tur || !T.turlar[durum.tur]) durum.tur = turlar[turlar.length - 1];
    kap._durum = durum; kap._T = T;
    var k = T.kunye || {};
    var kunye = [k.tarih, k.sehir, k.organizator].filter(Boolean).map(e).join(' · ');
    var sek = T.hesap ? [['tur', 'Eşlendirme / Sonuçlar'], ['siralama', 'Sıralama'], ['liste', 'Başlangıç listesi']]
      : [['siralama', 'Sıralama'], ['tur', 'Eşlendirme / Sonuçlar'], ['okul', 'Okullar'], ['liste', 'Başlangıç listesi']];
    if (T.hesap && durum.sekme === 'okul') durum.sekme = 'siralama';
    var ic = durum.sekme === 'siralama' ? (T.hesap ? tabloHesap(T, durum) : tabloSiralama(T)) : durum.sekme === 'okul' ? tabloOkul(T) : durum.sekme === 'liste' ? tabloListe(T)
      : (turlar.length ? '<div class="turlar" role="group" aria-label="Tur seç">' + turlar.map(function (n) {
          return '<button data-tur="' + n + '" aria-pressed="' + (n === durum.tur) + '">' + n + '. tur</button>';
        }).join('') + '</div>' + tabloTur(T, durum.tur) : '<p class="kucuk">Henüz tur yüklenmedi.</p>');

    kap.innerHTML =
      '<header class="trn-bas">' +
        (T.kategori ? '<p class="etiket">' + e(T.etkinlik) + '</p>' : '') +
        '<h1>' + e(T.kategori || T.etkinlik) + '</h1>' +
        '<p class="trn-kunye">' + kunye + '</p>' +
        '<p class="trn-durum"><span class="rozet ' + (T.durum === 'bitti' ? 'bitti' : 'canli') + '">' + e(durumYazi(T)) + '</span>' +
          (T.guncelleme ? '<span class="kucuk">Son güncelleme ' + e(zaman(T.guncelleme)) + '</span>' : '') + '</p>' +
      '</header>' +
      kategoriGecis(T, kap._kardes) + takipKutusu(T) +
      '<div class="sekmeler" role="tablist">' + sek.map(function (s) {
        return '<button role="tab" data-sekme="' + s[0] + '" aria-selected="' + (durum.sekme === s[0]) + '">' + s[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="arac"><label class="ara"><span class="gizli-metin">Ara</span><input type="search" placeholder="Çocuğunuzun adı ya da okul" value="' + e(durum.ara || '') + '"></label>' +
        '<button class="dugme cizgili yazdir" type="button">Yazdır</button></div>' +
      '<div class="trn-govde">' + (durum.sekme !== 'liste' ? '<div class="sablon-ust"><b>' + e(T.etkinlik || T.kategori) + '</b>' + (T.kategori && T.etkinlik ? '<span>' + e(T.kategori) + '</span>' : '') + '</div>' : '') + ic + '</div>' +
      '<p class="kucuk ara-bos" hidden>Aramaya uyan kayıt yok. Başka bir sekmeye ya da tura bakın.</p>' +
      '<div class="pencere" hidden></div>';
    suz(kap);
  }

  // Aynı turnuvanın diğer oyun kategorileri: başlığın altında düğmeler
  function kategoriGecis(T, L) {
    if (!L) return '';
    var ayni = L.filter(function (x) { return !x.gizli && (x.etkinlik || x.kategori) === (T.etkinlik || T.kategori); });
    if (ayni.length < 2) return '';
    return '<nav class="kat-gecis" aria-label="Bu turnuvanın kategorileri">' + oyunGruplari(ayni).map(function (og) {
      return '<div class="kg-oyun"><span class="kg-ad">' + e(og.oyun === 'Diğer' ? 'Kategoriler' : og.oyun) + '</span>' + og.kategoriler.map(function (x) {
        var ad = og.oyun === 'Diğer' ? (x.kategori || x.etkinlik) : kademe(x.kategori, og.oyun);
        return x.id === T.id ? '<span class="kg-kat secili" aria-current="page">' + e(ad) + '</span>'
          : '<a class="kg-kat" href="?t=' + encodeURIComponent(x.id) + '">' + e(ad) + (x.durum !== 'bitti' ? ' <i class="kg-canli" aria-label="sürüyor"></i>' : '') + '</a>';
      }).join('') + '</div>';
    }).join('') + '</nav>';
  }

  function suz(kap) {
    var q = katla((kap._durum.ara || '').trim());
    var gorunen = 0;
    kap.querySelectorAll('.trn-govde [data-ara]').forEach(function (tr) { tr.hidden = !!q && tr.getAttribute('data-ara').indexOf(q) < 0; if (!tr.hidden) gorunen++; });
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
      } else if (b.classList.contains('takip-et')) {
        var ta = takipAl(kap._T) === b.dataset.ad ? '' : b.dataset.ad; takipYaz(kap._T, ta);
        b.textContent = ta ? '★ Takip ediliyor (bırak)' : '☆ Bu sporcuyu takip et'; kap._takipDegisti = true;
      } else if (b.classList.contains('sporcu-paylas')) {
        var url = location.origin + location.pathname + '?t=' + encodeURIComponent(kap._T.id) + '&s=' + encodeURIComponent(b.dataset.ad);
        if (navigator.share) navigator.share({ title: ad(b.dataset.ad) + ' · ' + (kap._T.kategori || kap._T.etkinlik), url: url }).catch(function () {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { b.textContent = 'Bağlantı kopyalandı ✓'; }, function () { window.prompt('Bağlantı:', url); });
        else window.prompt('Bağlantı:', url);
      } else if (b.classList.contains('kapat')) kapat(kap);
    });
    kap.addEventListener('click', function (ev) { if (ev.target.classList && ev.target.classList.contains('pencere')) kapat(kap); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') kapat(kap); });
    kap.addEventListener('input', function (ev) { if (ev.target.type === 'search' && kap._durum && ev.target.id !== 'liste-ara') { kap._durum.ara = ev.target.value; suz(kap); } });
  }
  function kapat(kap) { var pen = kap.querySelector('.pencere'); if (pen && !pen.hidden) { pen.hidden = true; document.body.classList.remove('pencere-acik'); if (kap._takipDegisti && kap._T) { kap._takipDegisti = false; ciz(kap, kap._T, kap._durum); } if (kap._kapaninca) setTimeout(kap._kapaninca, 0); } }

  // ------------------------------------------------------------ liste sayfası
  // Kategori adından oyun: "İlkokul Motif Kategorisi" -> Motif; kalan kısım kademe: "İlkokul"
  var OYUNLAR = ['Motif', 'Kulami', 'Pentago', 'Abluka', 'Mangala', 'Küre', 'Satranç', 'Sudoku', 'Kakuro', 'Q-bitz', 'Qbitz', 'Akıl Küpü', 'Tangram', 'Reversi',
    'Hex', 'Go', 'Penguen', 'Quarto', 'Quoridor', 'Dama', 'Tavla', 'Rush Hour', 'Katamino', 'Hanoi', 'Zeka Küpü', 'Rubik', 'Sayı Bulmaca', 'Kendoku', 'Futoşiki', 'Nonogram'];
  function oyunBul(kategori) {
    var k = ' ' + katla(kategori || '') + ' ';
    for (var i = 0; i < OYUNLAR.length; i++) if (k.indexOf(' ' + katla(OYUNLAR[i]) + ' ') >= 0) return OYUNLAR[i];
    return '';
  }
  function kademe(kategori, oyun) {
    var x = String(kategori || '').replace(/\s*kategorisi\s*$/i, '');
    if (oyun) x = x.replace(new RegExp('\\s*' + oyun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), ' ').trim();
    return x || 'Sonuçlar';
  }
  // Aynı turnuvanın kategorileri oyuna göre: [{ oyun, kategoriler:[t...] }]
  function oyunGruplari(L) {
    var G = [], D = {};
    L.slice().sort(function (a, b) { return (a.kategori || '').localeCompare(b.kategori || '', 'tr'); }).forEach(function (t) {
      var o = oyunBul(t.kategori) || 'Diğer';
      if (!D[o]) { D[o] = { oyun: o, kategoriler: [] }; G.push(D[o]); }
      D[o].kategoriler.push(t);
    });
    G.sort(function (a, b) { return (a.oyun === 'Diğer') - (b.oyun === 'Diğer') || a.oyun.localeCompare(b.oyun, 'tr'); });
    return G;
  }

  // Turnuva listesi: her turnuva (etkinlik, ör. "Iğdır İl Turnuvası") bir kart; altında kategorileri.
  // Üstte şu an sürenler, altta tamamlananlar. Arama kutusu turnuva, kategori, şehir adında arar.
  function listeCiz(kap, L) {
    var eskiAra = kap.querySelector('#liste-ara'), araDeger = eskiAra ? eskiAra.value : '';
    L = L.filter(function (t) { return !t.gizli; });
    if (!L.length) { kap.innerHTML = '<header class="trn-bas"><p class="etiket">Turnuvalar</p><h1>Turnuva sonuçları</h1><p class="lede">Yayımlanmış turnuva henüz yok.</p></header>'; return; }
    var gruplar = [], dizin = {};
    L.slice().sort(function (a, b) { return (b.guncelleme || '').localeCompare(a.guncelleme || ''); }).forEach(function (t) {
      var k = (t.etkinlik || t.kategori || '').trim();
      if (!dizin[k]) { dizin[k] = { ad: k, kunye: t.kunye || {}, turnuvalar: [], son: t.guncelleme || '' }; gruplar.push(dizin[k]); }
      dizin[k].turnuvalar.push(t);
    });
    // Süren: en az bir kategorisi bitmemiş ve son 3 gün içinde güncellenmiş
    var simdi = Date.now();
    gruplar.forEach(function (g) {
      g.suruyor = g.turnuvalar.some(function (t) { return t.durum !== 'bitti' && simdi - new Date(t.guncelleme || 0).getTime() < 3 * 864e5; });
    });
    var kart = function (g) {
      var k = g.kunye, tarih = k.tarih || (g.son ? new Date(g.son).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
      var ara = katla([g.ad, k.sehir, k.tarih].concat(g.turnuvalar.map(function (t) { return t.kategori; })).join(' '));
      return '<section class="etkinlik' + (g.suruyor ? ' suren' : '') + '" data-ara="' + e(ara) + '"><div class="etkinlik-bas"><h2>' + e(g.ad) + '</h2>' +
        (g.suruyor ? '<span class="rozet canli">Canlı</span>' : '') + '</div>' +
        '<p class="kucuk etkinlik-kunye">' + [tarih, k.sehir].filter(Boolean).map(e).join(' · ') + ' · ' + g.turnuvalar.length + ' kategori</p>' +
        oyunGruplari(g.turnuvalar).map(function (og) {
          var tek = og.oyun === 'Diğer';
          return (tek ? '' : '<h3 class="oyun-ad">' + e(og.oyun) + '</h3>') + '<ul class="kategori">' + og.kategoriler.map(function (t) {
            var ad = tek ? (t.kategori && t.kategori !== g.ad ? t.kategori : 'Sonuçlar') : kademe(t.kategori, og.oyun);
            return '<li><a href="?t=' + encodeURIComponent(t.id) + '"><span class="kat-ad">' + e(ad) + '</span>' +
              '<span class="kucuk">' + (t.sporcu ? e(t.sporcu) + ' sporcu' : '') + '</span>' +
              '<span class="rozet ' + (t.durum === 'bitti' ? 'bitti' : 'canli') + '">' + e(t.durumYazi || '') + '</span></a></li>';
          }).join('') + '</ul>';
        }).join('') + '</section>';
    };
    var suren = gruplar.filter(function (g) { return g.suruyor; }), biten = gruplar.filter(function (g) { return !g.suruyor; });
    kap.innerHTML = '<header class="trn-bas"><p class="etiket">Turnuvalar</p><h1>Turnuva sonuçları</h1>' +
      '<p class="lede">Eşlendirmeler, sıralamalar ve okul / il sıralamaları. Süren turnuvalarda sayfa kendiliğinden yenilenir.</p></header>' +
      (gruplar.length > 2 ? '<div class="arac"><label class="ara"><span class="gizli-metin">Turnuva ara</span><input type="search" id="liste-ara" placeholder="Turnuva ara (ör. Iğdır, Kulami)"></label></div>' : '') +
      (suren.length ? '<h2 class="liste-bas">Şu an süren turnuvalar</h2>' + suren.map(kart).join('') : '') +
      (biten.length ? '<h2 class="liste-bas">' + (suren.length ? 'Tamamlanan turnuvalar' : 'Turnuvalar') + '</h2>' + biten.map(kart).join('') : '') +
      '<p class="kucuk ara-bos" hidden>Aramaya uyan turnuva yok.</p>';
    var g = kap.querySelector('#liste-ara');
    if (g) g.addEventListener('input', function () {
      var q = katla(g.value.trim()), n = 0;
      kap.querySelectorAll('section.etkinlik').forEach(function (s) { s.hidden = !!q && s.getAttribute('data-ara').indexOf(q) < 0; if (!s.hidden) n++; });
      kap.querySelectorAll('.liste-bas').forEach(function (h) { var x = h.nextElementSibling, gor = false; while (x && x.tagName === 'SECTION') { if (!x.hidden) gor = true; x = x.nextElementSibling; } h.hidden = !gor; });
      kap.querySelector('.ara-bos').hidden = n > 0;
    });
    if (g && araDeger) { g.value = araDeger; g.dispatchEvent(new Event('input')); }
  }

  // Süre sınırlı istek: yanıt vermeyen bağlantı sayfayı kilitlemesin
  function sureli(url, ms) {
    if (!window.AbortController) return fetch(url, { cache: 'no-store' });
    var c = new AbortController(), z = setTimeout(function () { c.abort(); }, ms);
    return fetch(url, { cache: 'no-store', signal: c.signal }).then(function (r) { clearTimeout(z); return r; }, function (h) { clearTimeout(z); throw h; });
  }
  function al(kok, yol, ek) {
    return sureli(kok + yol + (yol.indexOf('?') < 0 ? '?' : '&') + (ek || '') + 'v=' + Date.now(), 20000)
      .then(function (r) { if (r.status === 429) { canliKapat(); throw new Error('429'); } if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  var yeni = function (a, b) { return String((a && a.guncelleme) || '') >= String((b && b.guncelleme) || '') ? a : b; };
  // İki listeyi birleştir: her turnuvanın en yeni satırı
  function birlestir(A, B) {
    var M = {}, sira = [];
    (A || []).concat(B || []).forEach(function (x) { if (!x || !x.id) return; if (!M[x.id]) sira.push(x.id); M[x.id] = M[x.id] ? yeni(M[x.id], x) : x; });
    return sira.map(function (k) { return M[k]; });
  }
  // İki kaynaktan oku, yeni olanı al
  function ikiKaynak(yol) {
    var s = [null, null], hata = [null, null];
    var p = [al(VERI, yol).then(function (j) { s[0] = j; }, function (h) { hata[0] = h; })];
    if (canliAcik()) p.push(al(CANLI, yol, 'izleyici=1&').then(function (j) { s[1] = j; }, function (h) { hata[1] = h; }));
    return Promise.all(p).then(function () {
      if (s[0] && s[1]) return yol === 'liste.json' ? birlestir(s[0], s[1]) : yeni(s[1], s[0]);
      if (s[0] || s[1]) return s[0] || s[1];
      throw hata[0] || hata[1] || new Error('yok');
    });
  }
  // Son alınan veri telefonda saklanır: internet kesilirse en son eşlendirme ve sıralama görünmeye devam eder.
  function getir(yol) {
    var anahtar = 'trn:' + yol;
    return ikiKaynak(yol)
      .then(function (j) {
        try { localStorage.setItem(anahtar, JSON.stringify({ z: Date.now(), j: j })); } catch (e) { /* yer yok */ }
        cevrimdisi(null); return j;
      })
      .catch(function (h) {
        var k = null; try { k = JSON.parse(localStorage.getItem(anahtar) || 'null'); } catch (e) { /* bozuk */ }
        if (!k || String(h.message) === '404') throw h;
        cevrimdisi(k.z); return k.j;
      });
  }
  function cevrimdisi(z) {
    var u = document.getElementById('cevrimdisi');
    if (!z) { if (u) u.remove(); return; }
    if (!u) { u = document.createElement('p'); u.id = 'cevrimdisi'; u.setAttribute('role', 'status'); document.body.insertBefore(u, document.body.firstChild); }
    u.textContent = 'İnternet bağlantısı yok. ' + new Date(z).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + ' tarihli son sonuçlar gösteriliyor.';
  }

  function baslat() {
    var kap = document.getElementById('turnuva'); if (!kap) return;
    if (window.TURNUVA_ONIZLEME) return;   // yönetim ekranı: yalnız önizleme çizer
    var id = new URLSearchParams(location.search).get('t');
    baglaOlaylar(kap);
    var hata = function () { kap.innerHTML = '<header class="trn-bas"><h1>Sonuçlara ulaşılamadı</h1><p class="lede">Bağlantınızı denetleyip sayfayı yenileyin.</p><p><a class="ok" href="./">Bütün turnuvalar</a></p></header>'; };
    if (!id) {
      getir('liste.json').then(function (L) { kap._liste = JSON.stringify(L); listeCiz(kap, L); }).catch(hata);
      setInterval(function () {   // yeni turnuva ya da durum değişikliği listeye gelsin (arama yazılırken bozmadan)
        if (document.hidden || (document.activeElement && document.activeElement.tagName === 'INPUT')) return;
        getir('liste.json').then(function (L) { var j = JSON.stringify(L); if (j !== kap._liste) { kap._liste = j; listeCiz(kap, L); } }).catch(function () {});
      }, 60000);
      return;
    }
    var bekleyenCiz = null;
    var goster = function (T, ilk) {
      if (!ilk && kap._T && String(kap._T.guncelleme || '') >= String(T.guncelleme || '')) return T;   // eski ya da aynı sürüm
      document.title = (T.kategori || T.etkinlik) + ' · Turnuva sonuçları';
      var pen = kap.querySelector('.pencere'); var acik = pen && !pen.hidden;
      if (acik) { if (!bekleyenCiz || String(bekleyenCiz.guncelleme || '') < String(T.guncelleme || '')) bekleyenCiz = T; return T; }   // sporcu penceresi açıkken bozulmasın; kapanınca çizilir
      var d = kap._durum, eskiT = kap._T, tur = null, srTur = null;
      if (d && !ilk && eskiT) {
        // kullanıcı son turu izliyorsa yeni tur gelince ona geçilir; eski bir tura bakıyorsa yerinde kalır
        var eskiTurlar = turNolari(eskiT), eskiSon = eskiTurlar[eskiTurlar.length - 1];
        tur = d.tur === eskiSon ? null : d.tur;
        var eskiSr = eskiT.hesap ? hesapTurlari(eskiT) : [];
        srTur = d.srTur && d.srTur !== eskiSr[eskiSr.length - 1] ? d.srTur : null;
      }
      var odak = document.activeElement, araOdak = odak && odak.type === 'search' && kap.contains(odak), secim = araOdak ? [odak.selectionStart, odak.selectionEnd] : null;
      ciz(kap, T, d ? Object.assign({}, d, { tur: tur, srTur: srTur }) : null);
      // ?s=<ad>: paylaşılan sporcu bağlantısı, açılışta o sporcunun penceresi
      var sp = ilk && new URLSearchParams(location.search).get('s');
      if (sp && (T.sporcular || []).some(function (x) { return x.ad === sp; })) {
        var pn = kap.querySelector('.pencere'); pn.innerHTML = sporcuPenceresi(T, sp); pn.hidden = false; document.body.classList.add('pencere-acik');
      }
      if (araOdak) { var yeniAra = kap.querySelector('input[type=search]'); if (yeniAra) { yeniAra.focus(); try { yeniAra.setSelectionRange(secim[0], secim[1]); } catch (h) { /* */ } } }
      return T;
    };
    kap._kapaninca = function () { var pen = kap.querySelector('.pencere'); if (bekleyenCiz && (!pen || pen.hidden)) { var T = bekleyenCiz; bekleyenCiz = null; goster(T); } };
    kap.addEventListener('click', function () { setTimeout(kap._kapaninca, 50); });
    var yukle = function (ilk) { return getir('t/' + encodeURIComponent(id) + '.json').then(function (T) { return goster(T, ilk); }); };
    // Canlı: yeni sonuç gelene kadar bekleyen bağlantı (sunucu en çok 25 sn tutar), gelince hemen çiz
    var canliSurum = '', canliSon = 0;
    var canliDongu = function () {
      if (!canliAcik() || (kap._T && kap._T.durum === 'bitti')) return;
      if (document.hidden) { document.addEventListener('visibilitychange', function f() { if (!document.hidden) { document.removeEventListener('visibilitychange', f); canliDongu(); } }); return; }
      sureli(CANLI + 't/' + encodeURIComponent(id) + '.json?izleyici=1&bekle=' + encodeURIComponent(canliSurum) + '&v=' + Date.now(), 40000)
        .then(function (r) {
          if (r.status === 304) { canliSon = Date.now(); return null; }
          if (r.status === 429) { canliKapat(); return null; }
          if (!r.ok) throw new Error(r.status);
          return r.json();
        })
        .then(function (T) { if (T) { canliSon = Date.now(); canliSurum = T.guncelleme || ''; goster(T); } setTimeout(canliDongu, 300); })
        .catch(function () { setTimeout(canliDongu, 15000); });
    };
    yukle(true).then(function (T) {
      var geri = document.getElementById('geri'); if (geri) geri.hidden = false;
      getir('liste.json').then(function (L) { kap._kardes = L; if (kategoriGecis(T, L)) ciz(kap, kap._T, kap._durum); }).catch(function () {});
      if (T.durum !== 'bitti') {
        canliSurum = T.guncelleme || ''; canliDongu();
        // Yedek: GitHub sayfası (canlı kapalıysa ya da bağlantı koptuysa sonuçlar buradan gelir)
        var sonYedek = 0;
        setInterval(function () {
          if (document.hidden) return;
          var canliCalisiyor = canliAcik() && Date.now() - canliSon < 60000;
          if (canliCalisiyor && Date.now() - sonYedek < 120000) return;   // canlı bağlantı sağlamken GitHub'a 2 dk'da bir bakılır
          sonYedek = Date.now();
          al(VERI, 't/' + encodeURIComponent(id) + '.json').then(function (T) { goster(T); }).catch(function () {});
        }, YENILE_SN * 1000);
      }
    }).catch(function () {
      kap.innerHTML = '<header class="trn-bas"><h1>Turnuva bulunamadı</h1><p class="lede">Bağlantı eski olabilir.</p><p><a class="ok" href="./">Bütün turnuvalar</a></p></header>';
    });
  }

  window.Turnuva = { getir: getir, ciz: ciz, bagla: baglaOlaylar, durumYazi: durumYazi, okullar: okullar, sonTur: sonTur, VERI: VERI, CANLI: CANLI };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
