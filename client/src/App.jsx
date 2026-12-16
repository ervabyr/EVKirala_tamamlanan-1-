import React, { useEffect, useState } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import api from './api';

const money = n => new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0
}).format(Number(n || 0));

// GİRİŞ VE KAYIT EKRANI
function Login({ onLogin }) {
    const [mode, setMode] = useState('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [form, setForm] = useState({
        ad_soyad: '',
        telefon: '',
        dogum_tarihi: '',
        ehliyet_no: '',
        ehliyet_alis_tarihi: '',
        ehliyet_bitis_tarihi: ''
    });

    function updateForm(e) {
        setForm({ ...form, [e.target.name]: e.target.value });
    }

    async function submit(e) {
        e.preventDefault();
        setError('');
        setSuccess('');

        try {
            if (mode === 'register') {
                await api.post('/auth/register', {
                    ...form,
                    eposta: email,
                    sifre: password
                });

                setSuccess('Kaydınız oluşturuldu! Şimdi giriş yapabilirsiniz.');
                setMode('login');
                setPassword('');
                setForm({
                    ad_soyad: '',
                    telefon: '',
                    dogum_tarihi: '',
                    ehliyet_no: '',
                    ehliyet_alis_tarihi: '',
                    ehliyet_bitis_tarihi: ''
                });
            } else {
                const r = await api.post('/auth/login', {
                    eposta: email,
                    sifre: password
                });

                localStorage.setItem('ev_token', r.data.token);
                onLogin(r.data.user);
            }
        } catch (x) {
            setError(x.response?.data?.message || 'Bir hata oluştu.');
        }
    }

    return (
        <div className="login-wrap">
            <form className="login-card" onSubmit={submit}>
                <div className="logo">EV<span>Kirala</span></div>
                <p className="muted">Elektrikli araç kiralama ve filo yönetimi</p>

                <h2>{mode === 'login' ? 'Hoş geldiniz' : 'Yeni hesap oluştur'}</h2>

                {mode === 'register' && (
                    <>
                        <label>Ad Soyad</label>
                        <input
                            name="ad_soyad"
                            value={form.ad_soyad}
                            onChange={updateForm}
                            required
                        />

                        <label>Telefon</label>
                        <input
                            name="telefon"
                            type="tel"
                            value={form.telefon}
                            onChange={updateForm}
                            required
                        />

                        <label>Doğum Tarihi</label>
                        <input
                            type="date"
                            name="dogum_tarihi"
                            value={form.dogum_tarihi}
                            onChange={updateForm}
                            required
                        />

                        <label>Ehliyet Numarası</label>
                        <input
                            name="ehliyet_no"
                            value={form.ehliyet_no}
                            onChange={updateForm}
                            required
                        />

                        <label>Ehliyet Alış Tarihi</label>
                        <input
                            type="date"
                            name="ehliyet_alis_tarihi"
                            value={form.ehliyet_alis_tarihi}
                            onChange={updateForm}
                            required
                        />

                        <label>Ehliyet Bitiş Tarihi</label>
                        <input
                            type="date"
                            name="ehliyet_bitis_tarihi"
                            value={form.ehliyet_bitis_tarihi}
                            onChange={updateForm}
                            required
                        />
                    </>
                )}

                <label>E-posta</label>
                <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                />

                <label>Şifre</label>
                <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    minLength={mode === 'register' ? 8 : undefined}
                    required
                />

                <button className="primary">
                    {mode === 'login' ? 'Giriş yap' : 'Kayıt ol'}
                </button>

                {error && <p className="error">{error}</p>}
                {success && <p className="notice">{success}</p>}

                <p>
                    {mode === 'login'
                        ? 'Hesabınız yok mu?'
                        : 'Zaten hesabınız var mı?'}
                    {' '}
                    <button
                        type="button"
                        className="ghost"
                        onClick={() => {
                            setMode(mode === 'login' ? 'register' : 'login');
                            setError('');
                            setSuccess('');
                        }}
                    >
                        {mode === 'login' ? 'Kayıt Ol' : 'Giriş Yap'}
                    </button>
                </p>
            </form>
        </div>
    );
}

// ANA UYGULAMA
function App() {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (localStorage.getItem('ev_token')) {
            api.get('/me')
                .then(r => setUser(r.data))
                .catch(() => localStorage.removeItem('ev_token'))
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, []);

    // FO-04: Kullanıcı 30 dakika işlem yapmazsa istemci oturumu kapatılır.
    useEffect(() => {
        if (!user) return;
        let timer;
        const resetIdleTimer = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                localStorage.removeItem('ev_token');
                setUser(null);
            }, 30 * 60 * 1000);
        };
        const events = ['click','keydown','mousemove','touchstart','scroll'];
        events.forEach(event => window.addEventListener(event, resetIdleTimer));
        resetIdleTimer();
        return () => {
            clearTimeout(timer);
            events.forEach(event => window.removeEventListener(event, resetIdleTimer));
        };
    }, [user]);

    function logout() {
        localStorage.removeItem('ev_token');
        setUser(null);
    }

    if (loading) {
        return <div className="loading">EVKirala yükleniyor…</div>;
    }

    if (!user) {
        return <Login onLogin={setUser} />;
    }

    return (
        <div className="shell">
            <aside>
                <div className="logo">EV<span>Kirala</span></div>
                <p className="side-label">MENÜ</p>

                <Link to="/">Genel Bakış</Link>
                <Link to="/vehicles">Araçlar</Link>

                {user.role === 'Müşteri' && (
  <>
    <Link to="/my">Rezervasyonlarım</Link>
    <Link to="/profile">Profilim</Link>
  </>
)}
                {user.role === 'Şube Personeli' && (
                    <Link to="/operations">Teslim / İade</Link>
                )}

                {['Filo Sorumlusu', 'Yönetici'].includes(user.role) && (
                    <Link to="/fleet">Filo Yönetimi</Link>
                )}

                {user.role === 'Yönetici' && (
                    <Link to="/admin">Yönetim Paneli</Link>
                )}

                <div className="side-bottom">
                    <b>{user.name}</b>
                    <small>{user.role}</small>
                    <button className="ghost" onClick={logout}>
                        Çıkış yap
                    </button>
                </div>
            </aside>

            <main>
                <header>
                    <div>
                        <span className="muted">EVKirala /</span>
                        {' '}
                        <b>{user.role}</b>
                    </div>
                    <span className="avatar">{user.name?.[0]}</span>
                </header>

                <Routes>
                    <Route path="/" element={<Dashboard user={user} />} />
                    <Route path="/vehicles" element={<Vehicles user={user} />} />
                    <Route path="/my" element={<MyReservations />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/operations" element={<Operations />} />
                    <Route path="/fleet" element={<Fleet />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="*" element={<Dashboard user={user} />} />
                </Routes>
            </main>
        </div>
    );
}

// GENEL BAKIŞ
function Dashboard({ user }) {
    const [data, setData] = useState(null);

    useEffect(() => {
        if (user.role === 'Yönetici') {
            api.get('/admin/dashboard')
                .then(r => setData(r.data))
                .catch(() => {});
        }
    }, []);

    return (
        <section>
            <div className="welcome">
                <div>
                    <p className="eyebrow">ELEKTRİKLİ MOBİLİTE, KOLAY KİRALAMA</p>
                    <h1>Merhaba, {user.name?.split(' ')[0]} 👋</h1>
                    <p>EVKirala yönetim paneline hoş geldiniz.</p>
                </div>
                <div className="welcome-icon">⚡</div>
            </div>

            {user.role === 'Yönetici' && (
                <>
                    <h2>Genel performans</h2>
                    <div className="stats">
                        <Stat
                            title="Aylık gelir"
                            value={data ? money(data.aylikGelir) : '—'}
                            icon="₺"
                        />
                        <Stat
                            title="Araç doluluk oranı"
                            value={data ? `%${data.doluluk}` : '—'}
                            icon="↗"
                        />
                        <Stat
                            title="Açık hasar"
                            value={data ? data.acikHasar : '—'}
                            icon="⚠"
                        />
                        <Stat
                            title="Toplam araç"
                            value={data ? data.toplamArac : '—'}
                            icon="🚘"
                        />
                    </div>
                    <div className="panel revenue-chart"><h2>Son 6 ay gelir grafiği</h2><div className="bar-chart">{(data?.aylikTrend||[]).map(item=>{const max=Math.max(1,...(data?.aylikTrend||[]).map(x=>x.gelir));return <div className="bar-col" key={item.ay}><strong>{money(item.gelir)}</strong><div className="bar-track"><div className="bar-fill" style={{height:`${Math.max(3,item.gelir/max*100)}%`}}/></div><small>{item.ay}</small></div>})}</div></div>
                </>
            )}

            <div className="panel">
                <h2>Hızlı işlemler</h2>
                <div className="quick">
                    <Link to="/vehicles">🚘 Araçları görüntüle</Link>

                    {user.role === 'Müşteri' && (
                        <Link to="/my">📋 Rezervasyonlarım</Link>
                    )}

                    {user.role === 'Şube Personeli' && (
                        <Link to="/operations">
                            🔑 Teslim / iade işlemleri
                        </Link>
                    )}

                    {['Filo Sorumlusu', 'Yönetici'].includes(user.role) && (
                        <Link to="/fleet">🛠 Filo ve bakım yönetimi</Link>
                    )}
                </div>
            </div>
        </section>
    );
}

// İSTATİSTİK KARTI
function Stat({ title, value, icon }) {
    return (
        <div className="stat">
            <span>{icon}</span>
            <small>{title}</small>
            <strong>{value}</strong>
        </div>
    );
}

// ARAÇLAR
function Vehicles({ user }) {
    const [items, setItems] = useState([]);
    const [branches, setBranches] = useState([]);
    const [categories, setCategories] = useState([]);
    const [branch, setBranch] = useState('');
    const [start, setStart] = useState('');
    const [end, setEnd] = useState('');
    const [category, setCategory] = useState('');
    const [brand, setBrand] = useState('');
    const [minRange, setMinRange] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const [msg, setMsg] = useState('');

    async function load() {
        try {
            setMsg('');

            const params = {
                branch,
                start,
                end,
                category,
                brand: brand.trim(),
                minRange,
                maxPrice
            };

            const [v, b, c] = await Promise.all([
                api.get('/vehicles', { params }),
                api.get('/branches'),
                api.get('/categories')
            ]);

            setItems(v.data);
            setBranches(b.data);
            setCategories(c.data);
        } catch (e) {
            setMsg(e.response?.data?.message || 'Araçlar yüklenemedi.');
        }
    }

    useEffect(() => {
        load();
    }, []);

    function clearFilters() {
        setBranch('');
        setStart('');
        setEnd('');
        setCategory('');
        setBrand('');
        setMinRange('');
        setMaxPrice('');
        setMsg('');

        api.get('/vehicles')
            .then(r => setItems(r.data))
            .catch(e => setMsg(e.response?.data?.message || 'Araçlar yüklenemedi.'));
    }

    async function book(v) {
        if (user.role !== 'Müşteri') {
            setMsg('Rezervasyon oluşturmak için müşteri hesabıyla giriş yapın.');
            return;
        }

        if (!start || !end) {
            setMsg('Önce alış ve iade tarihlerini seçin.');
            return;
        }

        try {
            const r = await api.post('/reservations', {
                arac_id: v.arac_id,
                alis_sube_id: branch || v.sube_id,
                iade_sube_id: branch || v.sube_id,
                baslangic_tarihi: start,
                bitis_tarihi: end
            });

            const confirmPayment = window.confirm(
                `Rezervasyon özeti\n\nKira bedeli: ${money(r.data.toplam_ucret)}\nDepozito: ${money(r.data.depozito_tutari)}\n\nÖdeme simülasyonunu onaylıyor musunuz?`
            );
            if (!confirmPayment) {
                setMsg(`Rezervasyon #${r.data.rezervasyon_id} ödeme bekliyor. 30 dakika içinde ödeme yapılmazsa otomatik iptal edilir.`);
                return;
            }
            await api.post(`/reservations/${r.data.rezervasyon_id}/pay`);
            setMsg(`Rezervasyon #${r.data.rezervasyon_id} oluşturuldu. Kira ve depozito simülasyon ödemesi onaylandı.`);
        } catch (e) {
            setMsg(e.response?.data?.message || 'Rezervasyon yapılamadı.');
        }
    }

    return (
        <section>
            <div className="page-head">
                <div>
                    <p className="eyebrow">FİLO</p>
                    <h1>Elektrikli araçlar</h1>
                    <p className="muted">
                        İhtiyacınıza uygun aracınızı keşfedin.
                    </p>
                </div>
            </div>

            <div className="filters">
                <select
                    value={branch}
                    onChange={e => setBranch(e.target.value)}
                >
                    <option value="">Tüm şubeler</option>
                    {branches.map(b => (
                        <option value={b.sube_id} key={b.sube_id}>
                            {b.sube_adi}
                        </option>
                    ))}
                </select>

                <label>
                    Alış
                    <input
                        type="datetime-local"
                        value={start}
                        onChange={e => setStart(e.target.value)}
                    />
                </label>

                <label>
                    İade
                    <input
                        type="datetime-local"
                        value={end}
                        onChange={e => setEnd(e.target.value)}
                    />
                </label>

                <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                >
                    <option value="">Tüm kategoriler</option>
                    {categories.map(c => (
                        <option value={c.kategori_id} key={c.kategori_id}>
                            {c.kategori_adi}
                        </option>
                    ))}
                </select>

                <input
                    type="text"
                    placeholder="Marka ara"
                    value={brand}
                    onChange={e => setBrand(e.target.value)}
                />

                <input
                    type="number"
                    min="0"
                    placeholder="En az menzil (km)"
                    value={minRange}
                    onChange={e => setMinRange(e.target.value)}
                />

                <input
                    type="number"
                    min="0"
                    placeholder="En fazla günlük fiyat (₺)"
                    value={maxPrice}
                    onChange={e => setMaxPrice(e.target.value)}
                />

                <button onClick={load}>Ara</button>

                <button
                    type="button"
                    className="secondary"
                    onClick={clearFilters}
                >
                    Temizle
                </button>
            </div>

            {msg && <p className="notice">{msg}</p>}

            <div className="vehicle-grid">
                {items.map(v => (
                    <article className="vehicle" key={v.arac_id}>
                        <div className="car-art">⚡</div>

                        <div className="vehicle-body">
                            <span className="tag">{v.kategori_adi}</span>
                            <h3>{v.marka} {v.model}</h3>
                            <p className="muted">
                                {v.plaka} · {v.sube_adi}
                            </p>

                            <div className="car-spec">
                                <span>↗ {v.menzil_km} km menzil</span>
                                <span>🔋 %{v.guncel_sarj_yuzdesi}</span>
                            </div>

                            <div className="price">
                                {money(v.gunluk_fiyat)} <small>/ gün</small>
                            </div>

                            <p className="muted">
                                Depozito: {money(v.depozito_tutari)}
                            </p>

                            <button
                                className="primary"
                                onClick={() => book(v)}
                            >
                                Seç ve rezerve et
                            </button>
                        </div>
                    </article>
                ))}
            </div>

            {!items.length && (
                <div className="empty">
                    Uygun araç bulunamadı. Filtreleri değiştirmeyi deneyin.
                </div>
            )}
        </section>
    );
}

// REZERVASYONLARIM
function MyReservations() {
    const [rows, setRows] = useState([]);
    const [msg, setMsg] = useState('');

    async function load() {
        try {
            setRows((await api.get('/reservations/mine')).data);
        } catch (e) {
            setMsg(e.response?.data?.message || 'Kayıtlar yüklenemedi.');
        }
    }

    useEffect(() => {
        load();
    }, []);

    
async function cancel(id) {
  try {
    // Önce iade tutarını hesapla ve göster
    const preview = await api.get(`/reservations/${id}/cancel-preview`);

    const { kiraIadesi, depozitoIadesi, toplamIade } = preview.data;

    const onay = window.confirm(
      `Rezervasyon iptal edilecek.\n\n` +
      `Kira iadesi: ${money(kiraIadesi)}\n` +
      `Depozito iadesi: ${money(depozitoIadesi)}\n` +
      `Toplam iade: ${money(toplamIade)}\n\n` +
      `İptal işlemini onaylıyor musunuz?`
    );

    if (!onay) return;

    // Kullanıcı onaylarsa iptal et
    const r = await api.post(`/reservations/${id}/cancel`);

    setMsg(
      `${r.data.message} Kira iadesi: ${money(r.data.kiraIadesi)}, depozito iadesi: ${money(r.data.depozitoIadesi)}`
    );

    load();
  } catch (e) {
    setMsg(e.response?.data?.message || 'İptal işlemi başarısız.');
  }
}

    return (
        <section>
            <h1>Rezervasyonlarım</h1>

            {msg && <p className="notice">{msg}</p>}

            <div className="panel table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>No</th>
                            <th>Araç</th>
                            <th>Başlangıç</th>
                            <th>Bitiş</th>
                            <th>Toplam</th>
                            <th>Durum</th>
                            <th>İşlem</th>
                        </tr>
                    </thead>

                    <tbody>
                        {rows.map(z => (
                            <tr key={z.rezervasyon_id}>
                                <td>#{z.rezervasyon_id}</td>
                                <td>{z.marka} {z.model}</td>
                                <td>{new Date(z.baslangic_tarihi).toLocaleString('tr-TR')}</td>
                                <td>{new Date(z.bitis_tarihi).toLocaleString('tr-TR')}</td>
                                <td>{money(z.toplam_ucret)}</td>
                                <td><span className="tag">{z.durum}</span></td>
                                <td>
                                    {z.durum === 'Onaylandı' && (
                                        <button
                                            className="small danger"
                                            onClick={() => cancel(z.rezervasyon_id)}
                                        >
                                            İptal et
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {!rows.length && (
                    <p className="empty">Henüz rezervasyonunuz yok.</p>
                )}
            </div>
        </section>
    );
}

// MÜŞTERİ PROFİLİ
function Profile() {
  const [telefon, setTelefon] = useState('');
  const [ehliyet, setEhliyet] = useState('');
  const [sifre, setSifre] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadProfile() {
      try {
        const r = await api.get('/me');
        setTelefon(r.data.telefon || '');
        setEhliyet(r.data.ehliyet_bitis_tarihi
          ? r.data.ehliyet_bitis_tarihi.slice(0, 10)
          : '');
      } catch (e) {
        setMsg(e.response?.data?.message || 'Profil bilgileri yüklenemedi.');
      } finally {
        setLoading(false);
      }
    }
    loadProfile();
  }, []);

  async function save(e) {
    e.preventDefault();
    try {
      const data = {
        telefon,
        ehliyet_bitis_tarihi: ehliyet
      };

      if (sifre.trim()) data.sifre = sifre;

      const r = await api.patch('/me', data);
      setTelefon(r.data.user.telefon || '');
      setEhliyet(r.data.user.ehliyet_bitis_tarihi
        ? r.data.user.ehliyet_bitis_tarihi.slice(0, 10)
        : '');
      setSifre('');
      setMsg('Profil başarıyla güncellendi.');
    } catch (e) {
      setMsg(e.response?.data?.message || 'Güncelleme başarısız.');
    }
  }

  if (loading) return <p>Profil yükleniyor...</p>;

  return (
    <section className="panel">
      <h2>Profil Bilgilerim</h2>
      <form onSubmit={save}>
        <label>Telefon</label>
        <input
          value={telefon}
          onChange={e => setTelefon(e.target.value)}
          placeholder="Telefon numaranız"
        />

        <label>Ehliyet Bitiş Tarihi</label>
        <input
          type="date"
          value={ehliyet}
          onChange={e => setEhliyet(e.target.value)}
        />

        <label>Yeni Şifre</label>
        <input
          type="password"
          value={sifre}
          onChange={e => setSifre(e.target.value)}
          placeholder="Değiştirmek istemiyorsanız boş bırakın"
        />

        <button type="submit">Bilgilerimi Güncelle</button>
      </form>
      {msg && <p className="notice">{msg}</p>}
    </section>
  );
}
// TESLİM VE İADE İŞLEMLERİ
function Operations() {
    const [id, setId] = useState('');
    const [z, setZ] = useState(null);
    const [charge, setCharge] = useState(80);
    const [damage, setDamage] = useState(false);
    const [desc, setDesc] = useState('');
    const [msg, setMsg] = useState('');
    const [today, setToday] = useState([]);
    async function loadToday(){ try { setToday((await api.get('/staff/today')).data); } catch(e) { setMsg(e.response?.data?.message || 'Günlük liste alınamadı.'); } }
    useEffect(() => { loadToday(); }, []);

    async function find() {
        try {
            setZ((await api.get(`/staff/reservations/${id}`)).data);
            setMsg('');
        } catch (e) {
            setMsg(e.response?.data?.message || 'Rezervasyon bulunamadı.');
        }
    }

    async function action(type) {
        try {
            const r = await api.post(
                `/staff/${id}/${type}`,
                type === 'deliver'
                    ? { sarj: Number(charge) }
                    : {
                        sarj: Number(charge),
                        hasar: damage,
                        aciklama: desc
                    }
            );

            setMsg(r.data.message);
            setZ(null);
            loadToday();
        } catch (e) {
            setMsg(e.response?.data?.message || 'İşlem yapılamadı.');
        }
    }

    return (
        <section>
            <h1>Teslim ve iade</h1>
            <div className="panel table-wrap"><h2>Bugünkü teslim / iade listesi</h2><table><thead><tr><th>İşlem</th><th>Rezervasyon</th><th>Müşteri</th><th>Araç</th><th>Saat</th><th>Durum</th></tr></thead><tbody>{today.map(t=><tr key={`${t.rezervasyon_id}-${t.islem}`}><td>{t.islem}</td><td>#{t.rezervasyon_id}</td><td>{t.musteri}</td><td>{t.marka} {t.model} · {t.plaka}</td><td>{new Date(t.islem==='Teslim'?t.baslangic_tarihi:t.bitis_tarihi).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}</td><td>{t.durum}</td></tr>)}</tbody></table>{!today.length&&<p className="empty">Bugün için teslim veya iade kaydı bulunmuyor.</p>}</div>
            <div className="panel form-panel">
                <label>
                    Rezervasyon numarası
                    <input
                        value={id}
                        onChange={e => setId(e.target.value)}
                        placeholder="Örn. 1001"
                    />
                </label>

                <button onClick={find}>Rezervasyonu bul</button>
            </div>

            {msg && <p className="notice">{msg}</p>}

            {z && (
                <div className="panel">
                    <h2>{z.marka} {z.model} · {z.plaka}</h2>
                    <p>Müşteri: {z.musteri} | Durum: {z.durum}</p>

                    <label>
                        Şarj seviyesi (%)
                        <input
                            type="number"
                            min="0"
                            max="100"
                            value={charge}
                            onChange={e => setCharge(e.target.value)}
                        />
                    </label>

                    <div className="actions">
                        <button
                            className="primary"
                            onClick={() => action('deliver')}
                        >
                            Teslim et
                        </button>

                        <button onClick={() => action('return')}>
                            İade al
                        </button>
                    </div>

                    <label className="check">
                        <input
                            type="checkbox"
                            checked={damage}
                            onChange={e => setDamage(e.target.checked)}
                        />
                        Hasar var
                    </label>

                    <input
                        value={desc}
                        onChange={e => setDesc(e.target.value)}
                        placeholder="Hasar açıklaması (varsa)"
                    />
                </div>
            )}
        </section>
    );
}

// FİLO YÖNETİMİ: araç, bakım ve hasar takibi
function Fleet() {
    const [rows, setRows] = useState([]);
    const [maintenance, setMaintenance] = useState([]);
    const [damages, setDamages] = useState([]);
    const [msg, setMsg] = useState('');
    const [form, setForm] = useState({ arac_id:'', bakim_turu:'Periyodik bakım', baslangic_tarihi:'', bitis_tarihi:'', maliyet:'', aciklama:'' });
    const [damageForm, setDamageForm] = useState({ arac_id:'', hasar_aciklamasi:'' });
    const [newVehicle, setNewVehicle] = useState({ kategori_id:'', sube_id:'', plaka:'', marka:'', model:'', model_yili:'', batarya_kapasitesi_kwh:'', menzil_km:'', guncel_sarj_yuzdesi:100 });
    const [branches, setBranches] = useState([]);
    const [categories, setCategories] = useState([]);

    async function load() {
        try {
            const [v,m,d,b,c] = await Promise.all([
                api.get('/fleet/vehicles'), api.get('/fleet/maintenance'), api.get('/fleet/damages'), api.get('/branches'), api.get('/categories')
            ]);
            setRows(v.data); setMaintenance(m.data); setDamages(d.data); setBranches(b.data); setCategories(c.data);
        } catch(e) { setMsg(e.response?.data?.message || 'Filo verileri alınamadı.'); }
    }
    useEffect(() => { load(); }, []);

    async function planMaintenance(e) {
        e.preventDefault();
        try {
            await api.post('/maintenance', { ...form, arac_id:Number(form.arac_id), maliyet:form.maliyet ? Number(form.maliyet) : null });
            setMsg('Bakım planlandı; araç bakım durumuna alındı.');
            setForm({ arac_id:'', bakim_turu:'Periyodik bakım', baslangic_tarihi:'', bitis_tarihi:'', maliyet:'', aciklama:'' });
            load();
        } catch(e) { setMsg(e.response?.data?.message || 'Bakım planlanamadı.'); }
    }
    async function finishMaintenance(id) {
        try { await api.patch(`/fleet/maintenance/${id}/complete`); setMsg('Bakım tamamlandı.'); load(); }
        catch(e) { setMsg(e.response?.data?.message || 'İşlem yapılamadı.'); }
    }
    async function createDamage(e) {
        e.preventDefault();
        try { await api.post('/fleet/damages', { ...damageForm, arac_id:Number(damageForm.arac_id) }); setMsg('Hasar kaydı oluşturuldu; araç kiralamaya kapatıldı.'); setDamageForm({arac_id:'',hasar_aciklamasi:''}); load(); }
        catch(e) { setMsg(e.response?.data?.message || 'Hasar kaydı oluşturulamadı.'); }
    }
    async function updateDamage(id, durum, maliyet) {
        try { await api.patch(`/fleet/damages/${id}`, { durum, tamir_maliyeti:Number(maliyet||0) }); setMsg('Hasar kaydı güncellendi.'); load(); }
        catch(e) { setMsg(e.response?.data?.message || 'Hasar güncellenemedi.'); }
    }
    async function addVehicle(e) {
        e.preventDefault();
        try { await api.post('/fleet/vehicles', { ...newVehicle, kategori_id:Number(newVehicle.kategori_id), sube_id:Number(newVehicle.sube_id), model_yili:newVehicle.model_yili?Number(newVehicle.model_yili):null, batarya_kapasitesi_kwh:newVehicle.batarya_kapasitesi_kwh?Number(newVehicle.batarya_kapasitesi_kwh):null, menzil_km:Number(newVehicle.menzil_km), guncel_sarj_yuzdesi:Number(newVehicle.guncel_sarj_yuzdesi) }); setMsg('Araç eklendi.'); load(); }
        catch(e) { setMsg(e.response?.data?.message || 'Araç eklenemedi.'); }
    }
    async function editVehicle(v) {
        const marka=window.prompt('Marka',v.marka); if(marka===null)return;
        const model=window.prompt('Model',v.model); if(model===null)return;
        const menzil=window.prompt('Menzil (km)',v.menzil_km); if(menzil===null)return;
        const charge=window.prompt('Güncel şarj (%)',v.guncel_sarj_yuzdesi); if(charge===null)return;
        const status=window.prompt('Durum: Müsait / Kirada / Bakımda / Hasarlı',v.durum); if(status===null)return;
        try { await api.patch(`/fleet/vehicles/${v.arac_id}`,{marka,model,menzil_km:Number(menzil),guncel_sarj_yuzdesi:Number(charge),durum:status}); setMsg('Araç bilgileri güncellendi.'); load(); }
        catch(e) { setMsg(e.response?.data?.message || 'Araç güncellenemedi.'); }
    }

    return <section>
        <h1>Filo yönetimi</h1>
        {msg && <p className="notice">{msg}</p>}
        <div className="panel table-wrap"><h2>Araçlar</h2><table><thead><tr><th>Plaka</th><th>Araç</th><th>Kategori</th><th>Şube</th><th>Şarj</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>
        {rows.map(v => <tr key={v.arac_id}><td>{v.plaka}</td><td>{v.marka} {v.model}</td><td>{v.kategori_adi}</td><td>{v.sube_adi}</td><td>%{v.guncel_sarj_yuzdesi}</td><td><span className="tag">{v.durum}</span></td><td><button className="small" onClick={()=>editVehicle(v)}>Düzenle</button></td></tr>)}
        </tbody></table></div>
        <div className="panel form-panel"><h2>Araç ekle</h2><form onSubmit={addVehicle} className="filters">
            <input placeholder="Plaka" required value={newVehicle.plaka} onChange={e=>setNewVehicle({...newVehicle,plaka:e.target.value})}/>
            <input placeholder="Marka" required value={newVehicle.marka} onChange={e=>setNewVehicle({...newVehicle,marka:e.target.value})}/>
            <input placeholder="Model" required value={newVehicle.model} onChange={e=>setNewVehicle({...newVehicle,model:e.target.value})}/>
            <input type="number" placeholder="Model yılı" value={newVehicle.model_yili} onChange={e=>setNewVehicle({...newVehicle,model_yili:e.target.value})}/>
            <input type="number" step="0.1" placeholder="Batarya (kWh)" value={newVehicle.batarya_kapasitesi_kwh} onChange={e=>setNewVehicle({...newVehicle,batarya_kapasitesi_kwh:e.target.value})}/>
            <input type="number" placeholder="Menzil (km)" required value={newVehicle.menzil_km} onChange={e=>setNewVehicle({...newVehicle,menzil_km:e.target.value})}/>
            <input type="number" min="0" max="100" placeholder="Şarj %" value={newVehicle.guncel_sarj_yuzdesi} onChange={e=>setNewVehicle({...newVehicle,guncel_sarj_yuzdesi:e.target.value})}/>
            <select required value={newVehicle.kategori_id} onChange={e=>setNewVehicle({...newVehicle,kategori_id:e.target.value})}><option value="">Kategori</option>{categories.map(c=><option key={c.kategori_id} value={c.kategori_id}>{c.kategori_adi}</option>)}</select>
            <select required value={newVehicle.sube_id} onChange={e=>setNewVehicle({...newVehicle,sube_id:e.target.value})}><option value="">Şube</option>{branches.map(b=><option key={b.sube_id} value={b.sube_id}>{b.sube_adi}</option>)}</select>
            <button className="primary">Araç ekle</button>
        </form></div>
        <div className="panel form-panel"><h2>Bakım planla</h2><form onSubmit={planMaintenance} className="filters">
            <select required value={form.arac_id} onChange={e=>setForm({...form,arac_id:e.target.value})}><option value="">Araç seç</option>{rows.filter(v=>v.durum!=='Kirada').map(v=><option key={v.arac_id} value={v.arac_id}>{v.plaka} - {v.marka} {v.model}</option>)}</select>
            <input required placeholder="Bakım türü" value={form.bakim_turu} onChange={e=>setForm({...form,bakim_turu:e.target.value})}/>
            <label>Başlangıç<input required type="date" value={form.baslangic_tarihi} onChange={e=>setForm({...form,baslangic_tarihi:e.target.value})}/></label>
            <label>Bitiş<input type="date" value={form.bitis_tarihi} onChange={e=>setForm({...form,bitis_tarihi:e.target.value})}/></label>
            <input type="number" min="0" placeholder="Maliyet (TL)" value={form.maliyet} onChange={e=>setForm({...form,maliyet:e.target.value})}/>
            <input placeholder="Açıklama" value={form.aciklama} onChange={e=>setForm({...form,aciklama:e.target.value})}/>
            <button className="primary">Bakım kaydet</button>
        </form></div>
        <div className="panel table-wrap"><h2>Bakım kayıtları</h2><table><thead><tr><th>Araç</th><th>Tür</th><th>Başlangıç</th><th>Bitiş</th><th>Maliyet</th><th>İşlem</th></tr></thead><tbody>
        {maintenance.map(m=><tr key={m.bakim_id}><td>{m.plaka} - {m.marka}</td><td>{m.bakim_turu}</td><td>{String(m.baslangic_tarihi).slice(0,10)}</td><td>{m.bitis_tarihi?String(m.bitis_tarihi).slice(0,10):'Devam ediyor'}</td><td>{m.maliyet?money(m.maliyet):'—'}</td><td>{m.bitis_tarihi?'Tamamlandı':<button onClick={()=>finishMaintenance(m.bakim_id)}>Tamamla</button>}</td></tr>)}
        </tbody></table></div>
        <div className="panel form-panel"><h2>Hasar kaydı aç</h2><form onSubmit={createDamage} className="filters">
            <select required value={damageForm.arac_id} onChange={e=>setDamageForm({...damageForm,arac_id:e.target.value})}><option value="">Araç seç</option>{rows.map(v=><option key={v.arac_id} value={v.arac_id}>{v.plaka} - {v.marka} {v.model}</option>)}</select>
            <input required placeholder="Hasar açıklaması" value={damageForm.hasar_aciklamasi} onChange={e=>setDamageForm({...damageForm,hasar_aciklamasi:e.target.value})}/><button className="primary">Hasar kaydet</button>
        </form></div>
        <div className="panel table-wrap"><h2>Hasar kayıtları</h2><table><thead><tr><th>Araç</th><th>Açıklama</th><th>Durum</th><th>Tamir maliyeti (TL)</th><th>İşlem</th></tr></thead><tbody>
        {damages.map(d=><tr key={d.hasar_id}><td>{d.plaka}</td><td>{d.hasar_aciklamasi}</td><td>{d.durum}</td><td><input type="number" min="0" id={`damage-cost-${d.hasar_id}`} defaultValue={d.tamir_maliyeti||''}/></td><td><select defaultValue={d.durum} id={`damage-status-${d.hasar_id}`}><option>Açık</option><option>Tamirde</option><option>Kapandı</option></select><button onClick={()=>updateDamage(d.hasar_id,document.getElementById(`damage-status-${d.hasar_id}`).value,document.getElementById(`damage-cost-${d.hasar_id}`).value)}>Kaydet</button></td></tr>)}
        </tbody></table></div>
    </section>;
}

// YÖNETİM PANELİ
function Admin() {
    const [data,setData]=useState(null), [users,setUsers]=useState([]), [reservations,setReservations]=useState([]), [categories,setCategories]=useState([]), [branches,setBranches]=useState([]), [roles,setRoles]=useState([]), [campaigns,setCampaigns]=useState([]), [msg,setMsg]=useState('');
    const [newUser,setNewUser]=useState({ad_soyad:'',eposta:'',telefon:'',sifre:'',rol_id:'',sube_id:''});
    const [reportFilter,setReportFilter]=useState({from:'',to:'',branch:'',category:''});
    const [campaign,setCampaign]=useState({kategori_id:'',kampanya_adi:'',indirim_orani:10,baslangic_tarihi:'',bitis_tarihi:''});
    const [branchForm,setBranchForm]=useState({sube_adi:'',sehir:'',adres:'',telefon:''});
    async function load(){
        try { const [a,u,r,c,b,ro,ca]=await Promise.all([api.get('/admin/dashboard'),api.get('/admin/users'),api.get('/admin/reservations'),api.get('/admin/categories'),api.get('/admin/branches'),api.get('/admin/roles'),api.get('/admin/campaigns')]);
            setData(a.data);setUsers(u.data);setReservations(r.data);setCategories(c.data);setBranches(b.data);setRoles(ro.data);setCampaigns(ca.data);
        } catch(e){setMsg(e.response?.data?.message||'Yönetim verileri alınamadı.');}
    }
    useEffect(()=>{load();},[]);
    async function changeUser(id,roleId,active){try{await api.patch(`/admin/users/${id}`,{rol_id:Number(roleId),aktif_mi:active});setMsg('Kullanıcı yetkisi güncellendi.');load();}catch(e){setMsg(e.response?.data?.message||'Kullanıcı güncellenemedi.');}}
    async function changeCategory(c){try{await api.patch(`/admin/categories/${c.kategori_id}`,{gunluk_fiyat:Number(document.getElementById(`price-${c.kategori_id}`).value),depozito_tutari:Number(document.getElementById(`deposit-${c.kategori_id}`).value)});setMsg('Kategori fiyatı güncellendi.');load();}catch(e){setMsg(e.response?.data?.message||'Fiyat güncellenemedi.');}}
    async function addCampaign(e){e.preventDefault();try{await api.post('/admin/campaigns',{...campaign,kategori_id:Number(campaign.kategori_id),indirim_orani:Number(campaign.indirim_orani)});setMsg('Kampanya oluşturuldu.');setCampaign({kategori_id:'',kampanya_adi:'',indirim_orani:10,baslangic_tarihi:'',bitis_tarihi:''});load();}catch(e){setMsg(e.response?.data?.message||'Kampanya eklenemedi.');}}
    async function addBranch(e){e.preventDefault();try{await api.post('/admin/branches',branchForm);setMsg('Şube eklendi.');setBranchForm({sube_adi:'',sehir:'',adres:'',telefon:''});load();}catch(e){setMsg(e.response?.data?.message||'Şube eklenemedi.');}}
    async function editBranch(b){const sube_adi=window.prompt('Şube adı',b.sube_adi);if(sube_adi===null)return;const sehir=window.prompt('Şehir',b.sehir);if(sehir===null)return;const adres=window.prompt('Adres',b.adres||'');if(adres===null)return;const telefon=window.prompt('Telefon',b.telefon||'');if(telefon===null)return;try{await api.patch(`/admin/branches/${b.sube_id}`,{sube_adi,sehir,adres,telefon});setMsg('Şube bilgileri güncellendi.');load();}catch(e){setMsg(e.response?.data?.message||'Şube güncellenemedi.');}}
    async function addUser(e){e.preventDefault();try{await api.post('/admin/users',{...newUser,rol_id:Number(newUser.rol_id),sube_id:newUser.sube_id?Number(newUser.sube_id):null});setMsg('Kullanıcı oluşturuldu.');setNewUser({ad_soyad:'',eposta:'',telefon:'',sifre:'',rol_id:'',sube_id:''});load();}catch(e){setMsg(e.response?.data?.message||'Kullanıcı oluşturulamadı.');}}
    async function downloadReport(){try{const r=await api.get('/admin/reports.csv',{params:reportFilter,responseType:'blob'});const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download='evkirala-rapor.csv';a.click();URL.revokeObjectURL(url);}catch(e){setMsg(e.response?.data?.message||'Rapor indirilemedi.');}}
    return <section><h1>Yönetim paneli</h1>{msg&&<p className="notice">{msg}</p>}
        <div className="stats"><Stat title="Aylık gelir" value={data?money(data.aylikGelir):'—'} icon="₺"/><Stat title="Doluluk" value={data?`%${data.doluluk}`:'—'} icon="↗"/><Stat title="Açık hasar" value={data?.acikHasar??'—'} icon="⚠"/><Stat title="Toplam araç" value={data?.toplamArac??'—'} icon="🚘"/></div>
        <div className="panel form-panel"><h2>Yeni kullanıcı oluştur</h2><form onSubmit={addUser} className="filters"><input required placeholder="Ad soyad" value={newUser.ad_soyad} onChange={e=>setNewUser({...newUser,ad_soyad:e.target.value})}/><input required type="email" placeholder="E-posta" value={newUser.eposta} onChange={e=>setNewUser({...newUser,eposta:e.target.value})}/><input placeholder="Telefon" value={newUser.telefon} onChange={e=>setNewUser({...newUser,telefon:e.target.value})}/><input required type="password" minLength="8" placeholder="Şifre (en az 8 karakter, rakamlı)" value={newUser.sifre} onChange={e=>setNewUser({...newUser,sifre:e.target.value})}/><select required value={newUser.rol_id} onChange={e=>setNewUser({...newUser,rol_id:e.target.value})}><option value="">Rol seç</option>{roles.map(r=><option key={r.rol_id} value={r.rol_id}>{r.rol_adi}</option>)}</select><select value={newUser.sube_id} onChange={e=>setNewUser({...newUser,sube_id:e.target.value})}><option value="">Şube (opsiyonel)</option>{branches.map(b=><option key={b.sube_id} value={b.sube_id}>{b.sube_adi}</option>)}</select><button className="primary">Kullanıcı oluştur</button></form></div>
        <div className="panel table-wrap"><h2>Kullanıcı ve rol yönetimi</h2><table><thead><tr><th>Ad soyad</th><th>E-posta</th><th>Rol</th><th>Şube</th><th>Aktif</th><th>Kaydet</th></tr></thead><tbody>{users.map(u=><tr key={u.kullanici_id}><td>{u.ad_soyad}</td><td>{u.eposta}</td><td><select id={`role-${u.kullanici_id}`} defaultValue={roles.find(x=>x.rol_adi===u.rol_adi)?.rol_id}>{roles.map(r=><option key={r.rol_id} value={r.rol_id}>{r.rol_adi}</option>)}</select></td><td>{u.sube_adi||'—'}</td><td><input type="checkbox" id={`active-${u.kullanici_id}`} defaultChecked={u.aktif_mi}/></td><td><button onClick={()=>changeUser(u.kullanici_id,document.getElementById(`role-${u.kullanici_id}`).value,document.getElementById(`active-${u.kullanici_id}`).checked)}>Güncelle</button></td></tr>)}</tbody></table></div>
        <div className="panel table-wrap"><h2>Kategori fiyat ve depozito yönetimi</h2><table><thead><tr><th>Kategori</th><th>Günlük fiyat (TL)</th><th>Depozito (TL)</th><th>İşlem</th></tr></thead><tbody>{categories.map(c=><tr key={c.kategori_id}><td>{c.kategori_adi}</td><td><input type="number" min="0" id={`price-${c.kategori_id}`} defaultValue={c.gunluk_fiyat}/></td><td><input type="number" min="3000" max="10000" id={`deposit-${c.kategori_id}`} defaultValue={c.depozito_tutari}/></td><td><button onClick={()=>changeCategory(c)}>Kaydet</button></td></tr>)}</tbody></table></div>
        <div className="panel form-panel"><h2>Kampanya oluştur</h2><form onSubmit={addCampaign} className="filters"><input required placeholder="Kampanya adı" value={campaign.kampanya_adi} onChange={e=>setCampaign({...campaign,kampanya_adi:e.target.value})}/><select required value={campaign.kategori_id} onChange={e=>setCampaign({...campaign,kategori_id:e.target.value})}><option value="">Kategori</option>{categories.map(c=><option key={c.kategori_id} value={c.kategori_id}>{c.kategori_adi}</option>)}</select><input type="number" min="1" max="50" required value={campaign.indirim_orani} onChange={e=>setCampaign({...campaign,indirim_orani:e.target.value})} placeholder="İndirim %"/><label>Başlangıç<input type="date" required value={campaign.baslangic_tarihi} onChange={e=>setCampaign({...campaign,baslangic_tarihi:e.target.value})}/></label><label>Bitiş<input type="date" required value={campaign.bitis_tarihi} onChange={e=>setCampaign({...campaign,bitis_tarihi:e.target.value})}/></label><button className="primary">Kampanya ekle</button></form><ul>{campaigns.map(c=><li key={c.kampanya_id}>{c.kampanya_adi} – {c.kategori_adi} – %{c.indirim_orani}</li>)}</ul></div>
        <div className="panel form-panel"><h2>Şube ekle</h2><form onSubmit={addBranch} className="filters"><input required placeholder="Şube adı" value={branchForm.sube_adi} onChange={e=>setBranchForm({...branchForm,sube_adi:e.target.value})}/><input required placeholder="Şehir" value={branchForm.sehir} onChange={e=>setBranchForm({...branchForm,sehir:e.target.value})}/><input placeholder="Adres" value={branchForm.adres} onChange={e=>setBranchForm({...branchForm,adres:e.target.value})}/><input placeholder="Telefon" value={branchForm.telefon} onChange={e=>setBranchForm({...branchForm,telefon:e.target.value})}/><button className="primary">Şube ekle</button></form><div className="table-wrap"><table><thead><tr><th>Şube</th><th>Şehir</th><th>Adres</th><th>Telefon</th><th>İşlem</th></tr></thead><tbody>{branches.map(b=><tr key={b.sube_id}><td>{b.sube_adi}</td><td>{b.sehir}</td><td>{b.adres||'—'}</td><td>{b.telefon||'—'}</td><td><button className="small" onClick={()=>editBranch(b)}>Düzenle</button></td></tr>)}</tbody></table></div></div>
        <div className="panel table-wrap"><h2>Tüm rezervasyonlar</h2><table><thead><tr><th>No</th><th>Müşteri</th><th>Araç</th><th>Plaka</th><th>Başlangıç</th><th>Bitiş</th><th>Tutar</th><th>Durum</th></tr></thead><tbody>{reservations.map(r=><tr key={r.rezervasyon_id}><td>#{r.rezervasyon_id}</td><td>{r.ad_soyad}</td><td>{r.marka} {r.model}</td><td>{r.plaka}</td><td>{new Date(r.baslangic_tarihi).toLocaleString('tr-TR')}</td><td>{new Date(r.bitis_tarihi).toLocaleString('tr-TR')}</td><td>{money(r.toplam_ucret)}</td><td>{r.durum}</td></tr>)}</tbody></table></div>
        <div className="panel"><h2>Raporlama</h2><p className="muted">Tarih aralığı, şube ve kategoriye göre ödeme raporu.</p><div className="filters"><label>Başlangıç<input type="date" value={reportFilter.from} onChange={e=>setReportFilter({...reportFilter,from:e.target.value})}/></label><label>Bitiş<input type="date" value={reportFilter.to} onChange={e=>setReportFilter({...reportFilter,to:e.target.value})}/></label><select value={reportFilter.branch} onChange={e=>setReportFilter({...reportFilter,branch:e.target.value})}><option value="">Tüm şubeler</option>{branches.map(b=><option key={b.sube_id} value={b.sube_id}>{b.sube_adi}</option>)}</select><select value={reportFilter.category} onChange={e=>setReportFilter({...reportFilter,category:e.target.value})}><option value="">Tüm kategoriler</option>{categories.map(c=><option key={c.kategori_id} value={c.kategori_id}>{c.kategori_adi}</option>)}</select><button className="primary" onClick={downloadReport}>Filtreli CSV indir</button></div></div>
    </section>;
}

export default App;