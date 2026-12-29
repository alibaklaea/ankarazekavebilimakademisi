/* Tur sonuçlarından sporcu ve grup (okul / ilçe) sıralaması hesaplar.
   Eşitlik bozma Swiss Manager ile aynı (Turnuva_Programi/eslendirme.js, Mamak + Abluka ile doğrulandı):
   rakibin oynanmayan turları ½ sayılır; sporcunun kendi oynanmayan turunda sanal rakip
   puanı = o tur öncesi puanı + (1 − aldığı puan) + ½ × (kalan tur).
   TAZOF sırası: BH-1 (en kötü atılır) → SB → BHs (Buchholz toplamı) → aralarındaki maç → galibiyet → başlangıç no.
   Tarayıcıda window.TrnHesap, Node'da require. */
(function (kok) {
  'use strict';

  var ADLAR = { BH1: 'BH-1', BH: 'BH', SB: 'SB', SBH: 'BHs', AM: 'AM', G: 'Galibiyet' };
  var TAZOF = ['BH1', 'SB', 'SBH', 'AM', 'G'];

  // Swiss Manager sıralama dosyasının sütun başlığı -> ölçüt
  function olcutBul(baslik) {
    var b = String(baslik || '').toLocaleUpperCase('tr').replace(/\s+/g, '');
    if (/^BH(\/C1|-1|1)$/.test(b)) return 'BH1';
    if (b === 'BH' ) return 'BH';
    if (/^BHS$|^SUMBH|^SBH$/.test(b)) return 'SBH';
    if (/^SB$|SONNEBORN/.test(b)) return 'SB';
    if (/^RES\.?$|^DE$|^AM$/.test(b)) return 'AM';
    if (/^WIN|^G$|^GAL/.test(b)) return 'G';
    return null;
  }

  // "1-0" -> [sol, sağ, oynandı]
  function sonucCoz(s) {
    s = String(s || '').replace(/\s+/g, '').replace(/1\/2/g, '½').replace(/[Ff]/g, '').replace(/:/g, '-');
    var m = s.match(/^(1|0|½|0\.5)-(1|0|½|0\.5)$/);
    if (m) { var v = function (x) { return x === '½' || x === '0.5' ? 0.5 : +x; }; return [v(m[1]), v(m[2]), true]; }
    if (/^\+-+$/.test(s)) return [1, 0, false];
    if (/^-+\+$/.test(s)) return [0, 1, false];
    if (/^-{2,3}$/.test(s)) return [0, 0, false];
    return null;
  }
  // bay satırı: "1--" tam puan, "½--" yarım, "0--" gelmedi
  function bayPuan(s) {
    s = String(s || '').replace(/\s+/g, '').replace(/1\/2/g, '½');
    if (/^1/.test(s) || /^\+/.test(s)) return 1;
    if (/^½|^0\.5/.test(s)) return 0.5;
    if (/^0/.test(s) || /^-/.test(s)) return 0;
    return null;
  }

  function turTamMi(t) {
    return t.masalar.every(function (m) { return sonucCoz(m.sonuc); }) && t.bay.every(function (b) { return bayPuan(b.sonuc) != null; });
  }
  function tamTurlar(T) {
    return Object.keys(T.turlar || {}).map(Number).sort(function (a, b) { return a - b; })
      .filter(function (n) { return turTamMi(T.turlar[n]); });
  }

  // Sporcular: ad anahtar. Başlangıç no: liste > SM sıralaması > ilk görülme
  function sporcuListesi(T) {
    // Kesin bilgi: Swiss Manager sıralama ve eşlendirme dosyalarındaki B.NO. ve okul/il.
    // Alfabetik listedeki "No." bazen yalnız sıra sayısıdır; kesin numara yoksa kullanılır.
    var K = {};
    var kesin = function (s) {
      if (!s || !s.ad) return;
      var k = K[s.ad] = K[s.ad] || {};
      if (k.no == null && s.no != null) k.no = s.no;
      if (!k.kulup && s.kulup) k.kulup = s.kulup;
    };
    (T.ekSporcu || []).forEach(kesin);
    if (T.siralama) T.siralama.satirlar.forEach(kesin);
    var D = {}, L = [];
    var ekle = function (ad, no, kulup) {
      if (!ad) return;
      var k = K[ad] || {};
      if (!D[ad]) { D[ad] = { ad: ad, no: k.no != null ? k.no : no, kulup: k.kulup || kulup || '' }; L.push(D[ad]); }
      else { if (D[ad].no == null && no != null) D[ad].no = no; if (!D[ad].kulup && kulup) D[ad].kulup = kulup; }
    };
    (T.sporcular || []).forEach(function (s) { ekle(s.ad, s.no, s.kulup); });
    if (T.siralama) T.siralama.satirlar.forEach(function (s) { ekle(s.ad, s.no, s.kulup); });
    (T.ekSporcu || []).forEach(function (s) { ekle(s.ad, s.no, s.kulup); });
    Object.keys(T.turlar || {}).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) {
      var t = T.turlar[n];
      t.masalar.forEach(function (m) { ekle(m.sol.ad, m.sol.no); ekle(m.sag.ad, m.sag.no); });
      t.bay.forEach(function (b) { ekle(b.ad, b.no); });
    });
    var sira = 0;
    L.forEach(function (s) { if (s.no == null) s.no = 1000 + (++sira); });
    return L;
  }

  // k turdan sonra sporcu sıralaması
  // ayar (Swiss Manager dosyasından, T.esitlik): bhsSade = BHs rakiplerin sade BH'siyle; winHukmen === false = hükmen galibiyet WIN'e sayılmaz
  function sporcuSiralamasi(T, k, olcutler, ayar) {
    ayar = ayar || T.esitlik || {};
    olcutler = olcutler || TAZOF;
    var sporcular = sporcuListesi(T);
    var H = {};
    sporcular.forEach(function (s) { H[s.ad] = { s: s, puan: 0, turlar: [] }; });
    for (var n = 1; n <= k; n++) {
      var t = T.turlar[n]; if (!t) continue;
      var gorulen = {};
      t.masalar.forEach(function (m) {
        var r = sonucCoz(m.sonuc), a = H[m.sol.ad], b = H[m.sag.ad];
        gorulen[m.sol.ad] = gorulen[m.sag.ad] = 1;
        if (!r || !a || !b) return;
        a.puan += r[0]; b.puan += r[1];
        a.turlar.push({ tur: n, rakip: m.sag.ad, puan: r[0], oynandi: r[2] });
        b.turlar.push({ tur: n, rakip: m.sol.ad, puan: r[1], oynandi: r[2] });
      });
      t.bay.forEach(function (x) {
        var h = H[x.ad], p = bayPuan(x.sonuc); gorulen[x.ad] = 1;
        if (!h || p == null) return;
        h.puan += p; h.turlar.push({ tur: n, rakip: null, puan: p, oynandi: false });
      });
      Object.keys(H).forEach(function (ad) { if (!gorulen[ad]) H[ad].turlar.push({ tur: n, rakip: null, puan: 0, oynandi: false }); });
    }
    var tur = k;
    var duz = function (ad) { return H[ad].turlar.reduce(function (a, e) { return a + (e.oynandi ? e.puan : 0.5); }, 0); };
    var sanal = function (ad, e) {
      return H[ad].turlar.filter(function (x) { return x.tur < e.tur; }).reduce(function (a, x) { return a + x.puan; }, 0) + (1 - e.puan) + 0.5 * (tur - e.tur);
    };
    var deger = function (ad, e) { return e.oynandi ? duz(e.rakip) : sanal(ad, e); };
    var bh = function (ad, kes) {
      var v = H[ad].turlar.map(function (e) { return deger(ad, e); }).sort(function (a, b) { return a - b; });
      if (v.length <= kes) return 0;
      return v.slice(kes).reduce(function (a, b) { return a + b; }, 0);
    };
    // sade BH: rakiplerinin puanı (onların oynanmayan turu ½), kendi bay / yok turu ½ × tur (sanal rakip yok)
    var bhSade = function (ad) { return H[ad].turlar.reduce(function (a, e) { return a + (e.rakip ? duz(e.rakip) : 0.5 * tur); }, 0); };
    var hesap = {
      BH1: function (ad) { return bh(ad, 1); },
      BH: function (ad) { return bh(ad, 0); },
      SB: function (ad) { return H[ad].turlar.reduce(function (a, e) { return a + deger(ad, e) * e.puan; }, 0); },
      SBH: function (ad) { return H[ad].turlar.reduce(function (a, e) { return a + (e.rakip ? (ayar.bhsSade ? bhSade(e.rakip) : bh(e.rakip, 0)) : e.puan > 0 ? 0.5 * tur : 0); }, 0); },  // SM: hükmende gerçek rakibin BH'si; bay ½×tur; gelmediği tur 0
      G: function (ad) { return H[ad].turlar.filter(function (e) { return e.puan === 1 && (ayar.winHukmen !== false || e.oynandi || !e.rakip); }).length; }
    };
    var satir = sporcular.map(function (s) { return { ad: s.ad, no: s.no, kulup: s.kulup, puan: H[s.ad].puan, eb: {} }; });
    olcutler.forEach(function (o, i) {
      if (o !== 'AM') { satir.forEach(function (r) { r.eb[o] = yuvarla(hesap[o](r.ad)); }); return; }
      satir.forEach(function (r) { r.eb.AM = 0; });
      var gruplar = [];
      satir.forEach(function (r) {
        var g = gruplar.find(function (g) { var x = g[0]; return x.puan === r.puan && olcutler.slice(0, i).every(function (q) { return x.eb[q] === r.eb[q]; }); });
        g ? g.push(r) : gruplar.push([r]);
      });
      gruplar.forEach(function (g) {
        if (g.length < 2) return;
        var ic = {}; g.forEach(function (r) { ic[r.ad] = 1; });
        var tam = g.every(function (r) { return g.every(function (x) { return x === r || H[r.ad].turlar.some(function (e) { return e.oynandi && e.rakip === x.ad; }); }); });
        if (!tam) return;
        g.forEach(function (r) { r.eb.AM = H[r.ad].turlar.filter(function (e) { return e.oynandi && ic[e.rakip]; }).reduce(function (a, e) { return a + e.puan; }, 0); });
      });
    });
    satir.sort(function (a, b) {
      if (b.puan !== a.puan) return b.puan - a.puan;
      for (var i = 0; i < olcutler.length; i++) { var o = olcutler[i]; if (b.eb[o] !== a.eb[o]) return b.eb[o] - a.eb[o]; }
      return a.no - b.no;
    });
    // bütün ölçütlerde eşit olanlar aynı sırayı paylaşır (Swiss Manager gibi)
    satir.forEach(function (r, i) {
      var o = satir[i - 1];
      r.sira = o && o.puan === r.puan && olcutler.every(function (q) { return o.eb[q] === r.eb[q]; }) ? o.sira : i + 1;
    });
    return satir;
  }
  function yuvarla(x) { return Math.round(x * 1000) / 1000; }

  // Grup (okul / ilçe) sıralaması: toplam puan → aynı ölçütlerin toplamı (AM ve galibiyet hariç)
  // enIyi > 0 ise her gruptan en iyi N sporcu sayılır
  function grupSiralamasi(sporcuSira, grupBul, olcutler, enIyi) {
    olcutler = (olcutler || TAZOF).filter(function (o) { return o !== 'AM' && o !== 'G'; });
    var G = {}, L = [];
    var disarida = [];
    sporcuSira.forEach(function (r) {
      var g = grupBul(r);
      if (!g) { disarida.push(r.ad); return; }   // okulu/ilçesi bilinmeyen sporcu grup sıralamasına girmez
      if (!G[g]) { G[g] = { ad: g, uyeler: [] }; L.push(G[g]); }
      G[g].uyeler.push(r);
    });
    L.forEach(function (g) {
      g.uyeler.sort(function (a, b) { return a.sira - b.sira; });
      var say = enIyi ? g.uyeler.slice(0, enIyi) : g.uyeler;
      g.sporcu = g.uyeler.length; g.sayilan = say.length;
      g.puan = yuvarla(say.reduce(function (a, r) { return a + r.puan; }, 0));
      g.eb = {};
      olcutler.forEach(function (o) { g.eb[o] = yuvarla(say.reduce(function (a, r) { return a + (r.eb[o] || 0); }, 0)); });
      g.ortalama = g.sayilan ? yuvarla(g.puan / g.sayilan) : 0;
      g.adlar = say.map(function (r) { return r.ad; });
      delete g.uyeler;
    });
    grupSirala(L, olcutler);
    L.olcutler = olcutler; L.disarida = disarida;
    return L;
  }
  // toplam puan → ölçütlerin toplamı sırasıyla (ör. BH → SB → BHs); hepsi eşitse aynı sıra
  function grupSirala(L, olcutler) {
    var esit = function (a, b) { return a.puan === b.puan && olcutler.every(function (o) { return a.eb[o] === b.eb[o]; }); };
    L.sort(function (a, b) {
      if (b.puan !== a.puan) return b.puan - a.puan;
      for (var i = 0; i < olcutler.length; i++) { var o = olcutler[i]; if (b.eb[o] !== a.eb[o]) return b.eb[o] - a.eb[o]; }
      return a.ad.localeCompare(b.ad, 'tr');
    });
    L.forEach(function (g, i) { g.sira = i && esit(L[i - 1], g) ? L[i - 1].sira : i + 1; });
    return L;
  }

  // Kademe genel sıralaması (ör. il turnuvasında İlkokul'un bütün oyunları): her oyunun grup sıralaması toplanır.
  // parcalar: [{ liste: grupSiralamasi sonucu }] ; oyun[i] = o grubun i. oyundaki puanı
  function genelSiralama(parcalar, olcutler) {
    var G = {}, L = [];
    parcalar.forEach(function (p, i) {
      (p.liste || []).forEach(function (g) {
        var x = G[g.ad];
        if (!x) { x = G[g.ad] = { ad: g.ad, sporcu: 0, puan: 0, eb: {}, oyun: {} }; olcutler.forEach(function (o) { x.eb[o] = 0; }); L.push(x); }
        x.sporcu += g.sporcu || 0; x.puan += g.puan || 0; x.oyun[i] = g.puan || 0;
        olcutler.forEach(function (o) { x.eb[o] += (g.eb && g.eb[o]) || 0; });
      });
    });
    L.forEach(function (x) { x.puan = yuvarla(x.puan); olcutler.forEach(function (o) { x.eb[o] = yuvarla(x.eb[o]); }); });
    return grupSirala(L, olcutler);
  }

  var api = { TAZOF: TAZOF, ADLAR: ADLAR, olcutBul: olcutBul, sonucCoz: sonucCoz, bayPuan: bayPuan, turTamMi: turTamMi,
              tamTurlar: tamTurlar, sporcuListesi: sporcuListesi, sporcuSiralamasi: sporcuSiralamasi, grupSiralamasi: grupSiralamasi,
              genelSiralama: genelSiralama };
  kok.TrnHesap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
