/* Laboratuvar girişi. Laboratuvar dosyaları AES-256-GCM ile şifrelidir; anahtar kullanıcı adı ve
   şifreden türetilir, hiçbir bilgi sunucuya gönderilmez. Şifre bilinmeden dosya açılamaz. */
(() => {
  const AD = 'lab-oturum', TUR = 600000, KOK = new URL('.', document.currentScript.src);
  const h2b = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const b2h = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const duzAd = s => s.normalize('NFC').toLocaleLowerCase('tr').replace(/\s+/g, '').replace(/[çğıöşü]/g, c => 'cgiosu'['çğıöşü'.indexOf(c)]);
  const duzSifre = s => s.normalize('NFC').replace(/[\s-]+/g, '').toLowerCase();
  const depo = f => { try { return f(); } catch { return null; } };
  const oturum = () => depo(() => JSON.parse(sessionStorage.getItem(AD) || localStorage.getItem(AD)));
  const cikis = () => { depo(() => sessionStorage.removeItem(AD)); depo(() => localStorage.removeItem(AD)); };
  const getir = async (ad, tur) => { const r = await fetch(new URL(ad, KOK), { cache: 'no-cache' }); if (!r.ok) throw Error('ag'); return r[tur](); };

  async function turet(ad, sifre) {
    const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(duzSifre(sifre)), 'PBKDF2', false, ['deriveBits']);
    const h = b2h(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: e.encode('azba-laboratuvar|' + duzAd(ad)), iterations: TUR }, k, 512));
    return { id: h.slice(0, 32), k: h.slice(64) };
  }
  async function coz(anahtar, veri, ek) {
    const k = await crypto.subtle.importKey('raw', anahtar, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: veri.subarray(0, 12), additionalData: new TextEncoder().encode(ek) }, k, veri.subarray(12)));
  }
  /* Oturum geçerliyse içerik anahtarını, değilse null verir. */
  async function icAnahtar(o) {
    const L = await getir('kisiler.json', 'json');
    if (!o || !Object.hasOwn(L, o.id)) return null;
    try { return await coz(h2b(o.k), h2b(L[o.id]), 'kisi'); } catch { return null; }
  }

  const lab = document.documentElement.dataset.lab, durum = document.getElementById('durum');
  const AG = 'Laboratuvar yüklenemedi. İnternet bağlantınızı denetleyip yeniden deneyin.';

  /* ---- laboratuvar sayfası ---- */
  if (lab) {
    const girise = () => { depo(() => sessionStorage.setItem('lab-don', lab + location.hash)); location.replace(KOK); };
    (async () => {
      const o = oturum(); if (!o) return girise();
      try {
        const a = await icAnahtar(o); if (!a) { cikis(); return girise(); }
        const d = new TextDecoder().decode(await coz(a, new Uint8Array(await getir(lab + '.bin', 'arrayBuffer')), lab));
        document.open(); document.write(d); document.close();
      } catch { durum.textContent = AG; document.getElementById('yeniden').hidden = false; }
    })();
    return;
  }

  /* ---- giriş sayfası ---- */
  const f = document.getElementById('giris'), dugme = f.querySelector('button[type=submit]'), icerde = document.getElementById('icerde');
  const goster = v => { f.hidden = v; icerde.hidden = !v; };
  const LABLAR = [...icerde.querySelectorAll('[data-lab-ac]')];
  const git = () => {
    const d = depo(() => sessionStorage.getItem('lab-don')); depo(() => sessionStorage.removeItem('lab-don'));
    const [ad, ...h] = (d || '').split('#'), x = LABLAR.find(a => a.dataset.labAc === ad) || (LABLAR.length === 1 && LABLAR[0]);
    if (x) location.href = x.href + (h.length ? '#' + h.join('#') : ''); else goster(true);
  };
  document.getElementById('cik').onclick = () => { cikis(); goster(false); durum.textContent = 'Çıkış yapıldı.'; f.ad.focus(); };
  document.getElementById('goz').onclick = e => { const a = f.sifre.type === 'password'; f.sifre.type = a ? 'text' : 'password'; e.target.textContent = a ? 'Gizle' : 'Göster'; e.target.setAttribute('aria-pressed', a); };
  if (location.hash === '#cikis') { cikis(); history.replaceState(null, '', location.pathname); durum.textContent = 'Çıkış yapıldı.'; }
  else if (oturum()) goster(true);
  if (!window.isSecureContext || !crypto.subtle) { durum.textContent = 'Giriş için sayfayı https:// ile ve güncel bir tarayıcıda açın.'; return; }
  dugme.disabled = false;
  f.onsubmit = async e => {
    e.preventDefault(); if (dugme.disabled) return;
    if (!f.ad.value.trim() || !f.sifre.value.trim()) { durum.textContent = 'Kullanıcı adını ve şifreyi yazın.'; (f.ad.value.trim() ? f.sifre : f.ad).focus(); return; }
    dugme.disabled = true; durum.textContent = 'Denetleniyor…';
    try {
      const o = await turet(f.ad.value, f.sifre.value);
      if (await icAnahtar(o)) {
        cikis(); const s = JSON.stringify(o);
        try { (f.acik.checked ? localStorage : sessionStorage).setItem(AD, s); } catch { durum.textContent = 'Tarayıcınız girişi saklayamıyor. Gizli pencereyi kapatıp yeniden deneyin.'; dugme.disabled = false; return; }
        f.reset(); durum.textContent = 'Laboratuvar açılıyor…'; dugme.disabled = false; git(); return;
      }
      durum.textContent = 'Kullanıcı adı ya da şifre yanlış.'; f.sifre.select();
    } catch { durum.textContent = AG; }
    dugme.disabled = false;
  };
  /* geri tuşuyla dönülünce doğru hâli göster */
  addEventListener('pageshow', e => { if (e.persisted) { durum.textContent = ''; goster(!!oturum()); } });
})();
