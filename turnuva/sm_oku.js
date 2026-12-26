/* Swiss Manager Excel çıktılarını okur ve turnuva verisine çevirir.
   Tanınan dosyalar (sütunlar başlık adından bulunur, sıra değişse de okunur):
     - Alfabetik liste / Başlangıç sıralaması  -> sporcular
     - Eşlendirme_Sonuçlar_tur_N / Sonuçlar_tur_N -> turlar[N]
     - Geçici / Final sıralama listesi          -> siralama
   Tarayıcıda window.SMOku, Node'da require('./sm_oku.js'). */
(function (kok) {
  'use strict';

  var BUYUK = function (s) { return String(s == null ? '' : s).toLocaleUpperCase('tr').replace(/\s+/g, ' ').trim(); };
  var TEMIZ = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };

  // "12½" -> 12.5, "7,50" -> 7.5, "½" -> 0.5, "" -> null
  function sayi(x) {
    var s = TEMIZ(x).replace(/\s/g, '');
    if (!s) return null;
    var yarim = /½$/.test(s);
    s = s.replace('½', '').replace(',', '.');
    if (s === '' && yarim) return 0.5;
    if (!/^-?\d*\.?\d+$/.test(s)) return null;
    return parseFloat(s) + (yarim ? 0.5 : 0);
  }
  function tamsayi(x) { var n = sayi(x); return n != null && Math.floor(n) === n ? n : null; }

  var BAY_ADLARI = /^(-|—|tur|tur atlama|bay|bye|spielfrei|serbest|eşlendirilmedi|eslendirilmedi|not paired|nicht gepaart|unpaired)$/i;
  var RENK = { WHITE: 'Beyaz', BLACK: 'Siyah', 'WHİTE': 'Beyaz', 'WEİSS': 'Beyaz', 'BEYAZ': 'Beyaz', 'SİYAH': 'Siyah', WEISS: 'Beyaz', SCHWARZ: 'Siyah' };

  function bos(satir) { return !satir || satir.every(function (c) { return TEMIZ(c) === ''; }); }

  // Başlık satırını, üstündeki künye satırlarını ve gövdeyi ayırır
  function bolumle(satirlar) {
    var bas = -1;
    for (var i = 0; i < satirlar.length; i++) {
      var H = satirlar[i].map(BUYUK);
      var dolu = H.filter(Boolean).length;
      if (dolu >= 2 && H.some(function (h) { return h === 'MASA' || h === 'BO.' || h === 'SIRA' || h === 'RK.' || h === 'İSİM' || h === 'NAME' || h === 'B.NO.' || h === 'NO.' || h === 'SNO'; })) { bas = i; break; }
    }
    if (bas < 0) return null;
    var basliklar = [], kunye = {};
    for (var j = 0; j < bas; j++) {
      var ilk = TEMIZ(satirlar[j].find(function (c) { return TEMIZ(c) !== ''; }) || '');
      if (!ilk) continue;
      var m = ilk.match(/^([^:]{2,40}?)\s*:\s*(.*)$/);
      if (m && /ORGAN|DİREKTÖR|DIRECTOR|HAKEM|ARBITER|ŞEHİR|CITY|TARİH|DATE|YER|FEDERASYON|FEDERATION|TEMPO|RATE OF PLAY|ÜLKE|COUNTRY/.test(BUYUK(m[1]))) kunye[BUYUK(m[1])] = TEMIZ(m[2]); else basliklar.push(ilk);
    }
    var govde = [];
    for (var k = bas + 1; k < satirlar.length; k++) {
      var r = satirlar[k];
      if (bos(r)) { if (govde.length) break; else continue; }
      if (/swiss-manager|herzog/i.test(r.join(' '))) break;
      govde.push(r.map(TEMIZ));
    }
    // tür satırı: "Alfabetik liste", "Tur 3", "Final sıralaması", "3. turdan sonra sıralama" ...
    var tur = '';
    for (var b = basliklar.length - 1; b >= 0; b--) {
      if (/alfabetik|başlangıç|baslangic|^tur\s*\d+|^round\s*\d+|^(eşlendirme|eslendirme|sonuç|sonuc|pairings?|results?)\b.*\btur\b|\btur\s+\d+\s+de\b|\|\s*\d+\.\s*tur\b|^(eşlendirme|sonuç)\s*\|?\s*\d+\.?\s*tur|\d+\.?\s*tur(dan)?\s+sonra|after round|sıralama|siralama|ranking|çapraz|crosstable|liste/i.test(basliklar[b])) {
        tur = basliklar.splice(b, 1)[0]; break;
      }
    }
    return { basliklar: basliklar, kunye: kunye, turSatiri: tur, H: satirlar[bas].map(BUYUK), Hham: satirlar[bas].map(TEMIZ), govde: govde };
  }

  function kunyeOku(kunye) {
    var bul = function (re) { for (var k in kunye) if (re.test(k)) return kunye[k]; return ''; };
    return {
      organizator: bul(/ORGANİZATÖR|ORGANIZER|ORGANİZE/),
      direktor: bul(/DİREKTÖR|DIRECTOR/),
      hakem: bul(/BAŞHAKEM(?! YARD)|CHIEF ARBITER/) || bul(/HAKEM|ARBITER/),
      sehir: bul(/ŞEHİR|CITY|YER/),
      tarih: bul(/TARİH|DATE/)
    };
  }

  function eslendirmeOku(p, dosyaAdi) {
    var H = p.H;
    var masa = ['MASA', 'BO.', 'BRETT', 'BOARD'].map(function (k) { return H.indexOf(k); }).filter(function (i) { return i >= 0; })[0];
    if (masa == null) masa = -1;
    var sonuc = H.findIndex(function (h) { return h === 'SONUÇ' || h === 'RESULT' || h === 'ERGEBNIS'; });
    var bilinen = {};
    var ad = [], no = [], puan = [], grup = [];
    H.forEach(function (h, i) {
      if (i === masa || i === sonuc || !h) return;
      if (h === 'B.NO.' || h === 'NO.' || h === 'SNO') no.push(i);
      else if (h === 'PUAN' || h === 'PTS.' || h === 'PKT.' || h === 'PTS') puan.push(i);
      else if (/^(KULÜP|KULUP|CLUB|VEREIN|OKUL|İL|IL|ŞEHİR|SEHIR|CITY|İLÇE|ILCE|TAKIM|TEAM)\b|^İL ADI|^KULÜP\/ŞEHİR/.test(h)) grup.push(i);
      else if (!/^(ELO|RTG|FED|TİTR|TITLE|ULUSAL|NAT)/.test(h)) ad.push(i);
    });
    if (ad.length < 2 || sonuc < 0) return null;
    var sol = ad[0], sag = ad[1];
    var yan = function (L, solMu) { return L.filter(function (i) { return solMu ? i < sonuc : i > sonuc; })[0]; };
    var sutun = { solNo: yan(no, true), sagNo: yan(no, false), solPuan: yan(puan, true), sagPuan: yan(puan, false), solGrup: yan(grup, true), sagGrup: yan(grup, false) };
    var etiket = function (i) { return RENK[H[i]] || p.Hham[i]; };

    var turNo = null, m = (p.turSatiri.match(/(\d+)/) || (dosyaAdi || '').match(/tur_?(\d+)/i));
    if (m) turNo = parseInt(m[1], 10);
    if (!turNo) return null;

    var masalar = [], bay = [];
    p.govde.forEach(function (r) {
      var A = { ad: r[sol], no: sutun.solNo != null ? tamsayi(r[sutun.solNo]) : null, puan: sutun.solPuan != null ? sayi(r[sutun.solPuan]) : null };
      var B = { ad: r[sag], no: sutun.sagNo != null ? tamsayi(r[sutun.sagNo]) : null, puan: sutun.sagPuan != null ? sayi(r[sutun.sagPuan]) : null };
      if (sutun.solGrup != null && r[sutun.solGrup]) A.kulup = TEMIZ(r[sutun.solGrup]);
      if (sutun.sagGrup != null && r[sutun.sagGrup]) B.kulup = TEMIZ(r[sutun.sagGrup]);
      if (!A.ad) return;
      var s = (r[sonuc] || '').replace(/\s+/g, '');
      if (/^[-–—:]{0,2}$/.test(s)) s = '';   // şablondaki boş sonuç " - " ya da " - - " henüz oynanmadı demektir ("---" çift hükmendir, kalır)
      if (!B.ad || (B.no == null && BAY_ADLARI.test(B.ad))) { bay.push({ ad: A.ad, no: A.no, puan: A.puan, kulup: A.kulup, sonuc: s }); return; }
      masalar.push({ masa: tamsayi(r[masa]), sol: A, sag: B, sonuc: s });
    });
    var dolu = masalar.filter(function (x) { return x.sonuc; }).length;
    return { tur: 'eslendirme', no: turNo, baslik: p.turSatiri, solEtiket: etiket(sol), sagEtiket: etiket(sag), grupEtiket: sutun.solGrup != null ? p.Hham[sutun.solGrup] : '',
             masalar: masalar, bay: bay, sonucluMasa: dolu };
  }

  function siralamaOku(p, dosyaAdi) {
    var H = p.H, ozel = {};
    var bul = function (L) { for (var i = 0; i < H.length; i++) if (L.indexOf(H[i]) >= 0) return i; return -1; };
    ozel.sira = bul(['SIRA', 'RK.', 'RANK', 'RG.']);
    ozel.no = bul(['B.NO.', 'SNO', 'NO.']);
    ozel.ad = bul(['İSİM', 'NAME', 'AD SOYAD']);
    ozel.kulup = bul(['KULÜP/ŞEHİR', 'KULÜP', 'CLUB/CITY', 'OKUL']);
    ozel.fed = bul(['FED', 'FED.']);
    ozel.puan = bul(['PUAN', 'PTS.', 'PKT.', 'POINTS']);
    if (ozel.ad < 0 || ozel.puan < 0) return null;
    var dahil = {}; for (var k in ozel) if (ozel[k] >= 0) dahil[ozel[k]] = 1;
    var ek = [];
    H.forEach(function (h, i) { if (!dahil[i] && h) ek.push(i); });

    var final = /final/i.test(p.turSatiri);
    var turNo = null;
    var m = p.turSatiri.match(/(\d+)\s*\.?\s*(tur|round)/i) || p.turSatiri.match(/(tur|round)\s*(\d+)/i);
    if (m) turNo = parseInt(m[1].match(/\d/) ? m[1] : m[2], 10);
    if (!turNo) { var f = (dosyaAdi || '').match(/Listesi\s*(\d+)/i) || (dosyaAdi || '').match(/sıralama[^0-9]*(\d+)/i); if (f) turNo = parseInt(f[1], 10); }

    var satirlar = [];
    var sonSira = null;
    p.govde.forEach(function (r) {
      if (!r[ozel.ad]) return;
      var sira = ozel.sira >= 0 ? tamsayi(r[ozel.sira]) : null;
      if (sira == null) sira = sonSira; else sonSira = sira;  // eşit sıralarda boş bırakılan SIRA
      satirlar.push({
        sira: sira, no: ozel.no >= 0 ? tamsayi(r[ozel.no]) : null, ad: r[ozel.ad],
        kulup: ozel.kulup >= 0 ? r[ozel.kulup] : '', puan: sayi(r[ozel.puan]),
        ek: ek.map(function (i) { var v = sayi(r[i]); return v == null ? r[i] : v; })
      });
    });
    return { tur: 'siralama', no: turNo, final: final, baslik: p.turSatiri, sutunlar: ek.map(function (i) { return p.Hham[i]; }), satirlar: satirlar };
  }

  function listeOku(p) {
    var H = p.H;
    var ad = H.findIndex(function (h) { return h === 'İSİM' || h === 'NAME' || h === 'AD SOYAD'; });
    if (ad < 0) return null;
    var bno = H.indexOf('B.NO.'), sno = H.indexOf('NO.');
    var kulup = H.findIndex(function (h) { return /^KULÜP|^CLUB|^OKUL/.test(h); });
    var sporcular = [];
    p.govde.forEach(function (r) {
      if (!r[ad]) return;
      sporcular.push({ no: tamsayi(r[bno >= 0 ? bno : sno]), ad: r[ad], kulup: kulup >= 0 ? r[kulup] : '' });
    });
    return { tur: 'liste', sporcular: sporcular };
  }

  // satirlar: sheet_to_json(header:1) çıktısı
  function oku(satirlar, dosyaAdi) {
    var p = bolumle(satirlar || []);
    if (!p) return { tur: 'bilinmiyor', neden: 'Başlık satırı (MASA / SIRA / İSİM) bulunamadı' };
    var H = p.H, sonuc;
    var varmi = function (L) { return L.some(function (k) { return H.indexOf(k) >= 0; }); };
    if (varmi(['MASA', 'BO.', 'BRETT', 'BOARD']) || /^(tur|round)\s*\d+/i.test(p.turSatiri)) sonuc = eslendirmeOku(p, dosyaAdi);
    else if (varmi(['SIRA', 'RK.', 'RANK', 'RG.']) && varmi(['PUAN', 'PTS.', 'PTS', 'PKT.', 'POINTS'])) sonuc = siralamaOku(p, dosyaAdi);
    else sonuc = listeOku(p);
    if (!sonuc) return { tur: 'bilinmiyor', neden: 'Sütunlar tanınmadı: ' + p.Hham.filter(Boolean).join(', ') };
    sonuc.etkinlik = p.basliklar[0] || '';
    sonuc.kategori = p.basliklar.slice(1).join(' · ');
    sonuc.kunye = kunyeOku(p.kunye);
    return sonuc;
  }

  function kisaltma(s) {
    var harf = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'i̇': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
    return String(s || '').toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/[çğıöşüâîû]/g, function (c) { return harf[c]; })
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  }

  function yeniTurnuva(parca) {
    var yil = ((parca.kunye && parca.kunye.tarih) || '').match(/(\d{4})/);
    var id = kisaltma([parca.etkinlik, parca.kategori].filter(Boolean).join(' ')) || 'turnuva';
    if (yil && id.indexOf(yil[1]) < 0) id += '-' + yil[1];
    return { id: id, etkinlik: parca.etkinlik || '', kategori: parca.kategori || '', kunye: parca.kunye || {},
             sporcular: [], turlar: {}, siralama: null, durum: 'suruyor', okulEnIyi: 0, gizli: false };
  }

  // Bir okunmuş parçayı turnuvaya işler. Değişikliği anlatan kısa metin döner.
  function isle(T, p) {
    if (!T.etkinlik && p.etkinlik) T.etkinlik = p.etkinlik;
    if (!T.kategori && p.kategori) T.kategori = p.kategori;
    if (p.kunye) for (var k in p.kunye) if (p.kunye[k] && !(T.kunye || {})[k]) { T.kunye = T.kunye || {}; T.kunye[k] = p.kunye[k]; }
    if (p.tur === 'liste') { T.sporcular = p.sporcular; return 'Başlangıç listesi: ' + p.sporcular.length + ' sporcu'; }
    if (p.tur === 'eslendirme') {
      var eski = T.turlar[p.no];
      // Aynı turun iki dosyası: tarih biliniyorsa EN YENİ dosya kazanır (düzeltilen sonuç, yeniden eşlendirme);
      // tarih yoksa (tarayıcıdan yükleme) daha çok sonucu olan kalır.
      if (eski) {
        // Eşlendirme birebir aynıysa sonuçlar birleşir: sonradan kaydedilen "yalnız eşlendirme" listesi sonuçları silmez
        var imza = function (t) { return t.masalar.map(function (m) { return m.sol.ad + '|' + m.sag.ad; }).join('#'); };
        if (imza(eski) === imza(p)) {
          p = JSON.parse(JSON.stringify(p));   // önbellekteki dosya okumasını değiştirme
          var yeniOnde = (p.zaman && eski.zaman) ? p.zaman >= eski.zaman : true;
          p.masalar.forEach(function (m, i) {
            var e2 = eski.masalar[i].sonuc;
            if (!m.sonuc || (!yeniOnde && e2)) m.sonuc = e2 || m.sonuc;
          });
          p.bay.forEach(function (b) { var eb = eski.bay.filter(function (x) { return x.ad === b.ad; })[0]; if (eb && (!b.sonuc || (!yeniOnde && eb.sonuc))) b.sonuc = eb.sonuc || b.sonuc; });
          p.sonucluMasa = p.masalar.filter(function (m) { return m.sonuc; }).length;
          if (!yeniOnde) p.zaman = eski.zaman;
          p.baslik = p.baslik || eski.baslik; p.grupEtiket = p.grupEtiket || eski.grupEtiket;
        } else {
          var yeniMi = (p.zaman && eski.zaman) ? p.zaman >= eski.zaman : p.sonucluMasa >= eski.sonucluMasa;
          if (!yeniMi) return p.no + '. tur: eldeki dosya daha yeni, bu dosya atlandı';
        }
      }
      T.turlar[p.no] = { no: p.no, baslik: p.baslik || '', solEtiket: p.solEtiket, sagEtiket: p.sagEtiket, grupEtiket: p.grupEtiket || '',
                         masalar: p.masalar, bay: p.bay, sonucluMasa: p.sonucluMasa, zaman: p.zaman || null };
      if (p.grupEtiket && !T.grupEtiket) T.grupEtiket = p.grupEtiket;
      T.ekSporcu = T.ekSporcu || [];
      p.masalar.forEach(function (m) { [m.sol, m.sag].forEach(function (x) { if (x.kulup) T.ekSporcu.push({ ad: x.ad, no: x.no, kulup: x.kulup }); }); });
      p.bay.forEach(function (x) { if (x.kulup) T.ekSporcu.push({ ad: x.ad, no: x.no, kulup: x.kulup }); });
      return p.no + '. tur: ' + p.masalar.length + ' masa, ' + (p.sonucluMasa === p.masalar.length ? 'sonuçlar tam' : p.sonucluMasa + ' sonuç');
    }
    if (p.tur === 'siralama') {
      var e = T.siralama;
      if (e && !p.final && (e.final || (e.no || 0) > (p.no || 0))) return 'Sıralama (' + (p.no || '?') + '. tur): eldeki daha yeni, atlandı';
      T.siralama = { no: p.no, final: p.final, baslik: p.baslik, sutunlar: p.sutunlar, satirlar: p.satirlar };
      if (p.final) T.durum = 'bitti';
      return (p.final ? 'Final sıralaması' : 'Sıralama' + (p.no ? ' (' + p.no + '. tur sonrası)' : '')) + ': ' + p.satirlar.length + ' sporcu';
    }
    return '';
  }

  var api = { oku: oku, isle: isle, yeniTurnuva: yeniTurnuva, kisaltma: kisaltma, sayi: sayi };
  kok.SMOku = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
