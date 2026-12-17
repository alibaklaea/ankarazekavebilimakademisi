/* Yönetim: Excel -> turnuva verisi -> GitHub (turnuva-veri deposu) -> site ~1 dk içinde günceller. */
(function () {
  'use strict';
  var REPO = 'alibaklaea/turnuva-veri', DAL = 'main';
  var ANAHTAR_YERI = 'turnuva_gh_anahtar';
  var YEREL = /[?&]yerel\b/.test(location.search);   // geliştirme: yerel sunucuya yazar
  var $ = function (s, k) { return (k || document).querySelector(s); };
  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var calisma = {};      // id -> { T, gunluk:[], degisti }
  var yayindaki = null;  // liste.json

  $('#repo-ad').textContent = REPO;

  // ---------------------------------------------------------------- depo
  function anahtar() { return localStorage.getItem(ANAHTAR_YERI) || ''; }
  function gh(yontem, yol, govde) {
    if (YEREL) return fetch('/_yerel' + yol, { method: yontem, headers: { 'Content-Type': 'application/json' }, body: govde ? JSON.stringify(govde) : undefined })
      .then(function (r) { return r.status === 404 ? null : r.json(); });
    if (!anahtar()) return Promise.reject(new Error('Önce aşağıdaki "Bağlantı ayarı" bölümünden GitHub anahtarını girin.'));
    return fetch('https://api.github.com/repos/' + REPO + yol, {
      method: yontem, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + anahtar(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: govde ? JSON.stringify(govde) : undefined
    }).then(function (r) {
      if (r.status === 404 && yontem === 'GET') return null;
      return r.json().then(function (j) {
        if (!r.ok) {
          var m = r.status === 401 ? 'Anahtar geçersiz ya da süresi dolmuş.' : r.status === 403 ? 'Anahtarın bu depoya yazma izni yok (Contents: Read and write).' : (j.message || ('GitHub hatası ' + r.status));
          var h = new Error(m); h.durum = r.status; throw h;
        }
        return j;
      });
    });
  }
  function b64Cozu(b) { var s = atob(b.replace(/\s/g, '')); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new TextDecoder().decode(a); }
  function dosyaOku(yol) {
    return gh('GET', '/contents/' + yol + '?ref=' + DAL).then(function (j) {
      if (!j) return null;
      if (YEREL) return j;
      if (j.content) return JSON.parse(b64Cozu(j.content));
      return gh('GET', '/git/blobs/' + j.sha).then(function (b) { return JSON.parse(b64Cozu(b.content)); });  // 1 MB üstü
    });
  }
  // dosyalar: { yol: icerik(string) | null(sil) } -> tek commit
  function commitle(dosyalar, mesaj, deneme) {
    if (YEREL) return gh('POST', '/yaz', dosyalar);
    var ref, agac;
    return gh('GET', '/git/ref/heads/' + DAL).then(function (r) {
      ref = r.object.sha; return gh('GET', '/git/commits/' + ref);
    }).then(function (c) {
      var ogeler = Object.keys(dosyalar).map(function (y) {
        return dosyalar[y] == null ? { path: y, mode: '100644', type: 'blob', sha: null } : { path: y, mode: '100644', type: 'blob', content: dosyalar[y] };
      });
      return gh('POST', '/git/trees', { base_tree: c.tree.sha, tree: ogeler });
    }).then(function (t) {
      agac = t.sha; return gh('POST', '/git/commits', { message: mesaj, tree: agac, parents: [ref] });
    }).then(function (c) {
      return gh('PATCH', '/git/refs/heads/' + DAL, { sha: c.sha });
    }).catch(function (h) {
      if (h.durum === 422 && !deneme) return commitle(dosyalar, mesaj, true);  // aynı anda başka yükleme: bir kez daha dene
      throw h;
    });
  }

  // ---------------------------------------------------------------- yayındaki liste
  function listeYukle() {
    if (!YEREL && !anahtar()) return Promise.resolve([]);
    return dosyaOku('liste.json').then(function (L) { yayindaki = L || []; listeCiz(); return yayindaki; })
      .catch(function (h) { $('#yayin-liste').innerHTML = '<p class="kucuk hata">' + e(h.message) + '</p>'; return []; });
  }
  function listeCiz() {
    var L = yayindaki || [];
    if (!L.length) { $('#yayin-liste').innerHTML = '<p class="kucuk">Henüz yayınlanmış turnuva yok.</p>'; return; }
    $('#yayin-liste').innerHTML = '<div class="tablo-kap"><table class="y-liste"><tbody>' + L.slice().sort(function (a, b) { return (b.guncelleme || '').localeCompare(a.guncelleme || ''); }).map(function (t) {
      return '<tr><td><b>' + e(t.kategori || t.etkinlik) + '</b><br><span class="kucuk">' + e(t.etkinlik) + '</span></td>' +
        '<td class="kucuk">' + e(t.durumYazi || '') + (t.gizli ? ' · <b>gizli</b>' : '') + '</td>' +
        '<td class="kucuk">' + e(new Date(t.guncelleme).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })) + '</td>' +
        '<td style="text-align:right;white-space:nowrap"><a class="dugme cizgili" href="../?t=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener">Aç</a> ' +
        '<button class="dugme cizgili" data-duzenle="' + e(t.id) + '">Düzenle</button> ' +
        '<button class="dugme tehlike" data-sil="' + e(t.id) + '">Sil</button></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  $('#yayin-liste').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.duzenle) {
      var id = b.dataset.duzenle;
      b.disabled = true;
      dosyaOku('t/' + id + '.json').then(function (T) {
        if (T) { calisma[id] = { T: T, gunluk: [{ s: 'Yayındaki sürüm açıldı', t: 'bilgi' }], degisti: false }; kartlariCiz(); $('#calisma').scrollIntoView(); }
      }).finally(function () { b.disabled = false; });
    }
    if (b.dataset.sil) {
      if (!b.classList.contains('emin')) { b.classList.add('emin'); b.textContent = 'Emin misiniz? Sil'; setTimeout(function () { b.classList.remove('emin'); b.textContent = 'Sil'; }, 4000); return; }
      var sid = b.dataset.sil; b.disabled = true;
      var yeni = (yayindaki || []).filter(function (t) { return t.id !== sid; });
      var d = { 'liste.json': JSON.stringify(yeni, null, 1) }; d['t/' + sid + '.json'] = null;
      commitle(d, 'Turnuva silindi: ' + sid).then(function () { yayindaki = yeni; listeCiz(); }).catch(function (h) { b.disabled = false; alertSatir(h.message); });
    }
  });
  function alertSatir(m) { var y = $('#yayin-durum'); y.className = 'kucuk hata'; y.textContent = m; }

  // ---------------------------------------------------------------- dosya okuma
  function excelSatirlari(dosya) {
    return dosya.arrayBuffer().then(function (buf) {
      var wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
    });
  }

  function dosyalariIsle(dosyalar) {
    dosyalar = Array.prototype.filter.call(dosyalar, function (f) { return /\.(xls|xlsx|xlsm|csv)$/i.test(f.name); });
    if (!dosyalar.length) { alertSatir('Excel dosyası bulunamadı (.xls / .xlsx).'); return; }
    // Sıra: liste -> turlar (eşlendirme önce, sonuçlar sonra) -> sıralamalar
    var agirlik = function (n) { return /alfabetik|başlangıç/i.test(n) ? 0 : /tur_?\d/i.test(n) ? 1 : 2; };
    dosyalar = dosyalar.slice().sort(function (a, b) { return agirlik(a.name) - agirlik(b.name) || a.name.localeCompare(b.name, 'tr', { numeric: true }); });
    var hepsi = Promise.all(dosyalar.map(function (f) {
      return excelSatirlari(f).then(function (r) { return { ad: f.name, p: SMOku.oku(r, f.name) }; })
        .catch(function (h) { return { ad: f.name, p: { tur: 'bilinmiyor', neden: 'Dosya açılamadı: ' + h.message } }; });
    }));
    var liste = listeYukle();
    Promise.all([hepsi, liste]).then(function (s) {
      var okunan = s[0];
      var zincir = Promise.resolve();
      okunan.forEach(function (o) {
        zincir = zincir.then(function () {
          if (o.p.tur === 'bilinmiyor') { hataKarti(o.ad, o.p.neden); return; }
          var id = SMOku.yeniTurnuva(o.p).id;
          var hazir = calisma[id] ? Promise.resolve() : (
            (yayindaki || []).some(function (t) { return t.id === id; })
              ? dosyaOku('t/' + id + '.json').then(function (T) { calisma[id] = { T: T, gunluk: [{ s: 'Yayındaki sürümün üstüne eklenecek', t: 'bilgi' }] }; })
              : Promise.resolve().then(function () { calisma[id] = { T: SMOku.yeniTurnuva(o.p), gunluk: [{ s: 'Yeni turnuva', t: 'bilgi' }] }; })
          );
          return hazir.then(function () {
            var c = calisma[id], sonuc = SMOku.isle(c.T, o.p);
            c.gunluk.push({ s: sonuc, dosya: o.ad, t: /atlandı|korundu/.test(sonuc) ? 'uyari' : '' });
            c.degisti = true;
          });
        });
      });
      return zincir;
    }).then(kartlariCiz).catch(function (h) { alertSatir(h.message); });
  }

  var hatalar = [];
  function hataKarti(ad, neden) { hatalar.push({ ad: ad, neden: neden }); }

  // ---------------------------------------------------------------- kartlar
  function kartlariCiz() {
    var ids = Object.keys(calisma);
    $('#calisma').hidden = !ids.length && !hatalar.length;
    var h = hatalar.length ? '<div class="kart"><div class="kart-bas"><h3>Tanınmayan dosyalar</h3></div><ul class="gunluk">' +
      hatalar.map(function (x) { return '<li class="hata">' + e(x.neden) + ' <span class="dosya">— ' + e(x.ad) + '</span></li>'; }).join('') + '</ul></div>' : '';
    $('#kartlar').innerHTML = h + ids.map(function (id) {
      var c = calisma[id], T = c.T, k = T.kunye || {};
      var sayi = (T.siralama ? T.siralama.satirlar.length : (T.sporcular || []).length);
      return '<article class="kart" data-id="' + e(id) + '">' +
        '<div class="kart-bas"><h3>' + e(T.kategori || T.etkinlik) + '</h3><span class="rozet ' + (T.durum === 'bitti' ? 'bitti' : 'canli') + '">' + e(Turnuva.durumYazi(T)) + '</span></div>' +
        '<div class="alanlar">' +
          '<label class="genis">Etkinlik adı<input data-alan="etkinlik" value="' + e(T.etkinlik) + '"></label>' +
          '<label class="genis">Kategori (ör. İlkokul Abluka)<input data-alan="kategori" value="' + e(T.kategori) + '"></label>' +
          '<label>Tarih<input data-alan="kunye.tarih" value="' + e(k.tarih) + '" placeholder="05.11.2026"></label>' +
          '<label>Şehir / yer<input data-alan="kunye.sehir" value="' + e(k.sehir) + '"></label>' +
          '<label>Düzenleyen<input data-alan="kunye.organizator" value="' + e(k.organizator) + '"></label>' +
          '<label>Durum<select data-alan="durum"><option value="suruyor"' + (T.durum !== 'bitti' ? ' selected' : '') + '>Sürüyor (sayfa kendini yeniler)</option><option value="bitti"' + (T.durum === 'bitti' ? ' selected' : '') + '>Tamamlandı</option></select></label>' +
          '<label>Okul puanına sayılan<select data-alan="okulEnIyi">' + [0, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (+T.okulEnIyi === n ? ' selected' : '') + '>' + (n ? 'Her okuldan en iyi ' + n : 'Bütün sporcular') + '</option>'; }).join('') + '</select></label>' +
          '<label class="kutu"><input type="checkbox" data-alan="gizli"' + (T.gizli ? ' checked' : '') + '> Listede gizle (yalnız bağlantıyla açılır)</label>' +
        '</div>' +
        '<p class="kucuk">Adres: <code>turnuva/?t=' + e(id) + '</code> · ' + sayi + ' sporcu · ' + Object.keys(T.turlar || {}).length + ' tur</p>' +
        '<ul class="gunluk">' + c.gunluk.map(function (g) { return '<li class="' + (g.t || '') + '">' + e(g.s) + (g.dosya ? ' <span class="dosya">— ' + e(g.dosya) + '</span>' : '') + '</li>'; }).join('') + '</ul>' +
        '<div class="kart-dugmeler"><button class="dugme cizgili" data-onizle>Önizle</button><button class="dugme cizgili" data-kaldir>Bu turnuvayı yükleme</button></div>' +
        '<div class="onizleme" hidden></div>' +
      '</article>';
    }).join('');
    $('#yayin-durum').textContent = '';
  }

  $('#kartlar').addEventListener('input', alanDegisti);
  $('#kartlar').addEventListener('change', alanDegisti);
  function alanDegisti(ev) {
    var a = ev.target.dataset.alan; if (!a) return;
    var kart = ev.target.closest('.kart'), c = calisma[kart.dataset.id]; if (!c) return;
    var v = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
    if (a === 'okulEnIyi') v = +v;
    if (a.indexOf('kunye.') === 0) { c.T.kunye = c.T.kunye || {}; c.T.kunye[a.slice(6)] = v; } else c.T[a] = v;
    c.degisti = true;
    if (a === 'kategori' || a === 'etkinlik') $('h3', kart).textContent = c.T.kategori || c.T.etkinlik;
    if (a === 'durum') { var r = $('.kart-bas .rozet', kart); r.className = 'rozet ' + (v === 'bitti' ? 'bitti' : 'canli'); r.textContent = Turnuva.durumYazi(c.T); }
    var o = $('.onizleme', kart); if (!o.hidden) Turnuva.ciz(o, c.T, o._durum);
  }
  $('#kartlar').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var kart = b.closest('.kart'); if (!kart || !kart.dataset.id) return;
    var c = calisma[kart.dataset.id];
    if (b.hasAttribute('data-onizle')) {
      var o = $('.onizleme', kart);
      o.hidden = !o.hidden; b.textContent = o.hidden ? 'Önizle' : 'Önizlemeyi kapat';
      if (!o.hidden) { Turnuva.bagla(o); Turnuva.ciz(o, c.T); }
    }
    if (b.hasAttribute('data-kaldir')) { delete calisma[kart.dataset.id]; kartlariCiz(); }
  });

  // ---------------------------------------------------------------- yayınla
  function ozet(T) {
    return { id: T.id, etkinlik: T.etkinlik, kategori: T.kategori, kunye: T.kunye, durum: T.durum, durumYazi: Turnuva.durumYazi(T),
             sporcu: T.siralama ? T.siralama.satirlar.length : (T.sporcular || []).length, guncelleme: T.guncelleme, gizli: !!T.gizli };
  }
  $('#yayinla').addEventListener('click', function () {
    var ids = Object.keys(calisma); if (!ids.length) return;
    var btn = this, durum = $('#yayin-durum');
    btn.disabled = true; durum.className = 'kucuk'; durum.textContent = 'Yayınlanıyor…';
    var simdi = new Date().toISOString();
    listeYukle().then(function (L) {
      L = (L || []).slice();
      var d = {};
      ids.forEach(function (id) {
        var T = calisma[id].T; T.id = id; T.guncelleme = simdi;
        d['t/' + id + '.json'] = JSON.stringify(T);
        var i = L.findIndex(function (x) { return x.id === id; });
        if (i >= 0) L[i] = ozet(T); else L.push(ozet(T));
      });
      d['liste.json'] = JSON.stringify(L, null, 1);
      return commitle(d, 'Sonuç: ' + ids.map(function (id) { return calisma[id].T.kategori || id; }).join(', ')).then(function () { return L; });
    }).then(function (L) {
      yayindaki = L; listeCiz();
      var bas = Date.now();
      durum.innerHTML = 'Kaydedildi. Site güncelleniyor (genelde 30–60 sn)…';
      var ilk = ids[0];
      var bekle = function () {
        return fetch(Turnuva.VERI + 't/' + encodeURIComponent(ilk) + '.json?v=' + Date.now(), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
          .then(function (T) {
            var sn = Math.round((Date.now() - bas) / 1000);
            if (T && T.guncelleme === simdi) {
              durum.className = 'kucuk basari';
              durum.innerHTML = 'Sitede yayında (' + sn + ' sn). ' + ids.map(function (id) { return '<a href="../?t=' + encodeURIComponent(id) + '" target="_blank" rel="noopener">' + e(calisma[id].T.kategori || id) + '</a>'; }).join(' · ');
              ids.forEach(function (id) { calisma[id].degisti = false; calisma[id].gunluk = [{ s: 'Yayınlandı', t: 'bilgi' }]; });
              btn.disabled = false; return;
            }
            if (sn > 240) { durum.className = 'kucuk'; durum.textContent = 'Kaydedildi; site birkaç dakika içinde güncellenecek.'; btn.disabled = false; return; }
            durum.textContent = 'Kaydedildi. Site güncelleniyor… ' + sn + ' sn';
            setTimeout(bekle, 4000);
          });
      };
      bekle();
    }).catch(function (h) { btn.disabled = false; durum.className = 'kucuk hata'; durum.textContent = 'Yayınlanamadı: ' + h.message; });
  });

  // ---------------------------------------------------------------- girişler
  var birak = $('#birak');
  ['dragenter', 'dragover'].forEach(function (t) { birak.addEventListener(t, function (ev) { ev.preventDefault(); birak.classList.add('uzerinde'); }); });
  ['dragleave', 'drop'].forEach(function (t) { birak.addEventListener(t, function () { birak.classList.remove('uzerinde'); }); });
  birak.addEventListener('drop', function (ev) { ev.preventDefault(); hatalar = []; dosyalariIsle(ev.dataTransfer.files); });
  $('#dosya').addEventListener('change', function () { hatalar = []; dosyalariIsle(this.files); this.value = ''; });
  $('#klasor').addEventListener('change', function () { hatalar = []; dosyalariIsle(this.files); this.value = ''; });

  $('#anahtar').value = anahtar() ? '••••••••••••' : '';
  $('#anahtar-kaydet').addEventListener('click', function () {
    var v = $('#anahtar').value.trim(), d = $('#anahtar-durum');
    if (v && v.indexOf('•') < 0) localStorage.setItem(ANAHTAR_YERI, v);
    d.className = 'kucuk'; d.textContent = 'Deneniyor…';
    gh('GET', '').then(function (r) {
      if (!r) throw new Error(REPO + ' deposu bulunamadı ya da anahtar bu depoyu görmüyor.');
      if (r.permissions && !r.permissions.push) throw new Error('Anahtar depoyu görüyor ama yazamıyor (Contents: Read and write verin).');
      d.className = 'kucuk basari'; d.textContent = 'Bağlantı tamam. Bu bilgisayardan yayınlayabilirsiniz.';
      $('#anahtar').value = '••••••••••••'; listeYukle();
    }).catch(function (h) { d.className = 'kucuk hata'; d.textContent = h.message; });
  });
  $('#anahtar-sil').addEventListener('click', function () { localStorage.removeItem(ANAHTAR_YERI); $('#anahtar').value = ''; $('#anahtar-durum').textContent = 'Anahtar bu bilgisayardan silindi.'; });

  window.addEventListener('beforeunload', function (ev) {
    if (Object.keys(calisma).some(function (id) { return calisma[id].degisti; })) { ev.preventDefault(); ev.returnValue = ''; }
  });

  listeYukle();
})();
