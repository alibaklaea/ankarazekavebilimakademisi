/* Sanal laboratuvar üyeliği. Laboratuvar dosyaları AES-256-GCM ile şifrelidir; açma anahtarını sunucu
   yalnız giriş yapmış üyeye verir. Şifre sunucuda bcrypt özetiyle tutulur, cihazda saklanmaz. */
(() => {
  const SUNUCU = 'https://ulxcpemnsokemnxpuwby.supabase.co/rest/v1/rpc/', ACIK_ANAHTAR = 'sb_publishable_p3N6_neGBqSlH-FGZeEy4Q_mi7MvrQX';
  const AD = 'lab-uye', KOK = new URL('.', document.currentScript.src);
  const h2b = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const duzAd = s => s.normalize('NFC').toLocaleLowerCase('tr').replace(/\s+/g, '').replace(/[çğıöşü]/g, c => 'cgiosu'['çğıöşü'.indexOf(c)]);
  const depo = f => { try { return f(); } catch { return null; } };
  const jeton = () => depo(() => sessionStorage.getItem(AD) || localStorage.getItem(AD));
  const unut = () => { depo(() => sessionStorage.removeItem(AD)); depo(() => localStorage.removeItem(AD)); };
  const cagir = async (is, veri) => {
    const r = await fetch(SUNUCU + is, { method: 'POST', headers: { apikey: ACIK_ANAHTAR, 'Content-Type': 'application/json' }, body: JSON.stringify(veri) });
    if (!r.ok) throw Error('sunucu ' + r.status);
    return r.status === 204 ? null : r.json();
  };
  const cikis = () => { const j = jeton(); unut(); if (j) cagir('lab_cikis', { p_jeton: j }).catch(() => {}); };
  const lab = document.documentElement.dataset.lab, durum = document.getElementById('durum');
  const AG = 'Sunucuya ulaşılamadı. İnternet bağlantınızı denetleyip yeniden deneyin.';

  /* ---- laboratuvar sayfası ---- */
  if (lab) {
    const girise = () => { depo(() => sessionStorage.setItem('lab-don', lab + location.hash)); location.replace(KOK); };
    (async () => {
      const j = jeton(); if (!j) return girise();
      try {
        const [y, v] = await Promise.all([cagir('lab_ac', { p_jeton: j }), fetch(new URL(lab + '.bin', KOK), { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('dosya'); return r.arrayBuffer(); })]);
        if (!y.ok) { unut(); return girise(); }
        const k = await crypto.subtle.importKey('raw', h2b(y.anahtar), 'AES-GCM', false, ['decrypt']), b = new Uint8Array(v);
        const d = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: new TextEncoder().encode(lab) }, k, b.subarray(12)));
        document.open(); document.write(d); document.close();
      } catch { durum.textContent = 'Laboratuvar yüklenemedi. İnternet bağlantınızı denetleyip yeniden deneyin.'; document.getElementById('yeniden').hidden = false; }
    })();
    return;
  }

  /* ---- giriş ve kayıt sayfası ---- */
  const $ = id => document.getElementById(id), f = $('giris'), dugme = $('gonder'), icerde = $('icerde'), sil = $('silform');
  const LABLAR = [...icerde.querySelectorAll('[data-lab-ac]')];
  let kayit = false;
  const kip = k => {
    kayit = k; $('kutu-bas').textContent = k ? 'Kayıt olun' : 'Giriş yapın'; dugme.textContent = k ? 'Kayıt ol' : 'Giriş yap';
    $('kayit-not').hidden = $('sifre-not').hidden = !k; f.sifre.autocomplete = k ? 'new-password' : 'current-password';
    $('kip-soru').textContent = k ? 'Hesabınız var mı?' : 'Hesabınız yok mu?'; $('kip').textContent = k ? 'Giriş yapın' : 'Kayıt olun';
    $('unuttum').hidden = k;
  };
  const goster = v => { f.hidden = $('kip-satir').hidden = v; icerde.hidden = !v; if (!v) { sil.hidden = true; $('unuttum').hidden = kayit; } else $('unuttum').hidden = true; };
  const uyeGoster = async () => {
    goster(true); $('uye').textContent = '';
    try { const y = await cagir('lab_ac', { p_jeton: jeton() }); if (y.ok) $('uye').textContent = 'Kullanıcı: ' + y.ad; else { unut(); goster(false); durum.textContent = 'Oturumunuzun süresi dolmuş. Yeniden giriş yapın.'; } }
    catch { durum.textContent = AG; }
  };
  const git = () => {
    const d = depo(() => sessionStorage.getItem('lab-don')); depo(() => sessionStorage.removeItem('lab-don'));
    const [ad, ...h] = (d || '').split('#'), x = LABLAR.find(a => a.dataset.labAc === ad);
    if (x) location.href = x.href + (h.length ? '#' + h.join('#') : ''); else { durum.textContent = ''; uyeGoster(); }
  };
  const NEDEN = {
    ad: 'Kullanıcı adı 3–24 karakter olmalı; harf, rakam, nokta, tire ve alt çizgi kullanılabilir.', sifre: 'Şifre en az 8 karakter olmalı ve kullanıcı adıyla aynı olmamalı.',
    dolu: 'Bu kullanıcı adı alınmış. Başka bir ad deneyin.', yanlis: 'Kullanıcı adı ya da şifre yanlış.',
    bekle: 'Çok sayıda yanlış deneme yapıldı. 10 dakika sonra yeniden deneyin.', yogun: 'Şu anda çok fazla kayıt var. Biraz sonra yeniden deneyin.' };
  $('kip').onclick = () => { kip(!kayit); durum.textContent = ''; f.ad.focus(); };
  $('goz').onclick = e => { const a = f.sifre.type === 'password'; f.sifre.type = a ? 'text' : 'password'; e.target.textContent = a ? 'Gizle' : 'Göster'; e.target.setAttribute('aria-pressed', a); };
  $('cik').onclick = () => { cikis(); kip(false); goster(false); durum.textContent = 'Çıkış yapıldı.'; f.ad.focus(); };
  if (location.hash === '#cikis') { cikis(); history.replaceState(null, '', location.pathname); durum.textContent = 'Çıkış yapıldı.'; }
  if (location.hash === '#kayit') kip(true);
  if (!window.isSecureContext || !crypto.subtle) { durum.textContent = 'Giriş için sayfayı https:// ile ve güncel bir tarayıcıda açın.'; return; }
  if (jeton()) uyeGoster();
  dugme.disabled = false;

  f.onsubmit = async e => {
    e.preventDefault(); if (dugme.disabled) return;
    const ad = duzAd(f.ad.value), sifre = f.sifre.value, hata = (m, x) => { durum.textContent = m; x.focus(); };
    if (!ad) return hata('Kullanıcı adını yazın.', f.ad);
    if (!sifre) return hata('Şifreyi yazın.', f.sifre);
    if (kayit && !/^[a-z0-9][a-z0-9._-]{2,23}$/.test(ad)) return hata(NEDEN.ad, f.ad);
    if (kayit && (sifre.length < 8 || sifre.toLowerCase() === ad)) return hata(NEDEN.sifre, f.sifre);
    if (new TextEncoder().encode(sifre).length > 72) return hata(kayit ? 'Şifre çok uzun. Daha kısa bir şifre seçin.' : NEDEN.yanlis, f.sifre);
    dugme.disabled = true; durum.textContent = kayit ? 'Hesap açılıyor…' : 'Giriş yapılıyor…';
    try {
      const y = await cagir(kayit ? 'lab_kayit' : 'lab_giris', { p_ad: ad, p_sifre: sifre });
      if (y.ok) {
        unut();
        try { (f.acik.checked ? localStorage : sessionStorage).setItem(AD, y.jeton); f.reset(); f.sifre.type = 'password'; $('goz').textContent = 'Göster'; $('goz').setAttribute('aria-pressed', false); git(); }
        catch { durum.textContent = 'Tarayıcınız girişi saklayamıyor. Gizli pencereyi kapatıp yeniden deneyin.'; }
      } else hata(NEDEN[y.neden] || AG, y.neden === 'dolu' || y.neden === 'ad' ? f.ad : f.sifre);
    } catch { durum.textContent = AG; }
    dugme.disabled = false;
  };

  $('silac').onclick = () => { sil.hidden = !sil.hidden; if (!sil.hidden) sil.sil_ad.focus(); };
  sil.onsubmit = async e => {
    e.preventDefault(); const b = sil.querySelector('button'); if (b.disabled) return; b.disabled = true;
    try {
      const y = await cagir('lab_sil', { p_ad: duzAd(sil.sil_ad.value), p_sifre: sil.sil_sifre.value });
      if (y.ok) { unut(); sil.reset(); kip(false); goster(false); durum.textContent = 'Hesap silindi.'; } else durum.textContent = NEDEN[y.neden] || AG;
    } catch { durum.textContent = AG; }
    b.disabled = false;
  };
  addEventListener('pageshow', e => { if (e.persisted) { durum.textContent = ''; jeton() ? uyeGoster() : goster(false); } });
})();
