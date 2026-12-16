import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, query } from './db.js';
import { auth, allow } from './middleware.js';
import { wrap, daysBetween, chargeFee, lateFee } from './helpers.js';

dotenv.config();
const app = express();
app.use(helmet());
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://localhost:5174'
  ]
}));
app.use(express.json());
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'EVKirala API' }));

// Kimlik doğrulama
app.post('/api/auth/register', wrap(async (req, res) => {
  const { ad_soyad, eposta, telefon, dogum_tarihi, ehliyet_no, ehliyet_alis_tarihi, ehliyet_bitis_tarihi, sifre } = req.body;
  if (!ad_soyad || !eposta || !telefon || !dogum_tarihi || !ehliyet_no || !ehliyet_alis_tarihi || !ehliyet_bitis_tarihi || !sifre || sifre.length < 8 || !/\d/.test(sifre))
    return res.status(400).json({ message: 'Tüm kayıt alanları zorunludur. Şifre en az 8 karakter olmalı ve rakam içermelidir.' });
  const role = await query("SELECT rol_id FROM rol WHERE rol_adi='Müşteri'");
  if (!role.rowCount) return res.status(500).json({ message: 'Müşteri rolü bulunamadı.' });
  const existing = await query('SELECT 1 FROM kullanici WHERE LOWER(eposta)=LOWER($1)', [eposta]);
  if (existing.rowCount) return res.status(409).json({ message: 'Bu e-posta adresi zaten kayıtlı.' });
  const hash = await bcrypt.hash(sifre, 10);
  const out = await query(
    `INSERT INTO kullanici(rol_id,ad_soyad,eposta,sifre_hash,telefon,dogum_tarihi,ehliyet_no,ehliyet_alis_tarihi,ehliyet_bitis_tarihi)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kullanici_id,ad_soyad,eposta`,
    [role.rows[0].rol_id, ad_soyad, eposta.toLowerCase(), hash, telefon, dogum_tarihi, ehliyet_no, ehliyet_alis_tarihi, ehliyet_bitis_tarihi]
  );
  res.status(201).json(out.rows[0]);
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const { eposta, sifre } = req.body;
  if (!eposta || !sifre) return res.status(400).json({ message: 'E-posta ve şifre zorunludur.' });
  const out = await query(
    `SELECT k.*,r.rol_adi FROM kullanici k JOIN rol r USING(rol_id)
     WHERE LOWER(k.eposta)=LOWER($1) AND k.aktif_mi=true`, [eposta]
  );
  if (!out.rowCount) return res.status(401).json({ message: 'E-posta veya şifre hatalı.' });
  const u = out.rows[0];
  if (u.kilit_bitis_zamani && new Date(u.kilit_bitis_zamani) > new Date())
    return res.status(423).json({ message: 'Hesap 15 dakika kilitli.' });
  if (!await bcrypt.compare(sifre, u.sifre_hash)) {
    const n = Number(u.hatali_giris_sayisi || 0) + 1;
    await query(
      `UPDATE kullanici SET hatali_giris_sayisi=$1,
       kilit_bitis_zamani=CASE WHEN $1>=5 THEN NOW()+INTERVAL '15 minutes' ELSE NULL END
       WHERE kullanici_id=$2`, [n, u.kullanici_id]
    );
    return res.status(401).json({ message: 'E-posta veya şifre hatalı.' });
  }
  await query('UPDATE kullanici SET hatali_giris_sayisi=0,kilit_bitis_zamani=NULL WHERE kullanici_id=$1', [u.kullanici_id]);
  const user = { id: u.kullanici_id, name: u.ad_soyad, email: u.eposta, role: u.rol_adi, branchId: u.sube_id };
  res.json({ token: jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '8h' }), user });
}));
app.get('/api/me', auth, wrap(async (req, res) => {
  const result = await query(
    `SELECT telefon, ehliyet_bitis_tarihi
     FROM kullanici
     WHERE kullanici_id = $1`,
    [req.user.id]
  );

  res.json({
    ...req.user,
    ...result.rows[0]
  });
}));
// Müşteri profil bilgilerini güncelleme
app.patch('/api/me', auth, allow('Müşteri'), wrap(async (req, res) => {
  const { telefon, ehliyet_bitis_tarihi, sifre } = req.body;

  if (sifre && (sifre.length < 8 || !/\d/.test(sifre))) {
    return res.status(400).json({
      message: 'Şifre en az 8 karakter olmalı ve rakam içermelidir.'
    });
  }

  const fields = [];
  const values = [];

  if (telefon !== undefined) {
    values.push(telefon);
    fields.push(`telefon=$${values.length}`);
  }

  if (ehliyet_bitis_tarihi !== undefined) {
    values.push(ehliyet_bitis_tarihi);
    fields.push(`ehliyet_bitis_tarihi=$${values.length}`);
  }

  if (sifre) {
    values.push(await bcrypt.hash(sifre, 10));
    fields.push(`sifre_hash=$${values.length}`);
  }

  if (!fields.length) {
    return res.status(400).json({
      message: 'Güncellenecek bilgi bulunamadı.'
    });
  }

  values.push(req.user.id);

  const result = await query(
    `UPDATE kullanici
     SET ${fields.join(', ')}
     WHERE kullanici_id=$${values.length}
     RETURNING kullanici_id, ad_soyad, eposta, telefon, ehliyet_bitis_tarihi`,
    values
  );

  res.json({
    message: 'Profil başarıyla güncellendi.',
    user: result.rows[0]
  });
}));

// Genel listeler ve araç arama
app.get('/api/branches', wrap(async (req, res) => res.json((await query('SELECT * FROM sube ORDER BY sube_adi')).rows)));
app.get('/api/categories', wrap(async (req, res) => res.json((await query('SELECT * FROM arackategorisi ORDER BY kategori_id')).rows)));

app.get('/api/vehicles', wrap(async (req, res) => {
  const { branch, start, end, category, brand, minRange, maxPrice } = req.query;
  const p = [], w = ["a.durum='Müsait'", 'a.guncel_sarj_yuzdesi>=20', '(a.sonraki_bakim_tarihi IS NULL OR a.sonraki_bakim_tarihi>CURRENT_DATE)', "NOT EXISTS(SELECT 1 FROM hasarkaydi h WHERE h.arac_id=a.arac_id AND h.durum IN ('Açık','Tamirde'))"];
  const add = (v, clause) => { p.push(v); w.push(clause.replace('?', `$${p.length}`)); };
  if (branch) add(branch, 'a.sube_id=?');
  if (category) add(category, 'a.kategori_id=?');
  if (brand) add(`%${brand}%`, 'a.marka ILIKE ?');
  if (minRange) add(minRange, 'a.menzil_km>=?');
  if (maxPrice) add(maxPrice, 'k.gunluk_fiyat<=?');
  if (start && end) {
    p.push(end, start);
    w.push(`NOT EXISTS(SELECT 1 FROM rezervasyon z WHERE z.arac_id=a.arac_id AND z.durum<>'İptal' AND z.baslangic_tarihi<$${p.length-1} AND z.bitis_tarihi>$${p.length})`);
  }
  const sql = `SELECT a.*,k.kategori_adi,k.gunluk_fiyat,k.depozito_tutari,s.sube_adi
    FROM arac a JOIN arackategorisi k USING(kategori_id) JOIN sube s USING(sube_id)
    WHERE ${w.join(' AND ')} ORDER BY k.gunluk_fiyat`;
  res.json((await query(sql, p)).rows);
}));
// Müşteri rezervasyonları
app.post('/api/reservations', auth, allow('Müşteri'), wrap(async (req, res) => {
  const { arac_id, alis_sube_id, iade_sube_id, baslangic_tarihi, bitis_tarihi, kampanya_id } = req.body;
  const c = await pool.connect();

  try {
    await c.query('BEGIN');

    const u = (await c.query('SELECT * FROM kullanici WHERE kullanici_id=$1 FOR UPDATE', [req.user.id])).rows[0];

    if (!u || !u.dogum_tarihi || !u.ehliyet_alis_tarihi || !u.ehliyet_bitis_tarihi)
      throw Error('Doğum tarihi ve ehliyet bilgileri gereklidir.');

    const age = (Date.now() - new Date(u.dogum_tarihi).getTime()) / 31557600000;
    const licence = (Date.now() - new Date(u.ehliyet_alis_tarihi).getTime()) / 31557600000;

    if (age < 21 || licence < 2 || new Date(u.ehliyet_bitis_tarihi) < new Date(bitis_tarihi))
      throw Error('Yaş veya ehliyet koşulları sağlanmıyor.');

    const days = daysBetween(baslangic_tarihi, bitis_tarihi);

    if (days < 1 || days > 30 || new Date(baslangic_tarihi) < new Date() ||
        new Date(baslangic_tarihi) > new Date(Date.now() + 90 * 86400000))
      throw Error('Kiralama 1-30 gün olmalı; başlangıç tarihi en fazla 90 gün sonrası olabilir.');

    const v = (await c.query(
      'SELECT a.*,k.gunluk_fiyat,k.depozito_tutari FROM arac a JOIN arackategorisi k USING(kategori_id) WHERE arac_id=$1 FOR UPDATE',
      [arac_id]
    )).rows[0];

    if (!v || v.durum !== 'Müsait' || v.guncel_sarj_yuzdesi < 20)
      throw Error('Araç uygun değil.');

    const overlap = await c.query(
      "SELECT 1 FROM rezervasyon WHERE arac_id=$1 AND durum<>'İptal' AND baslangic_tarihi<$3 AND bitis_tarihi>$2",
      [arac_id, baslangic_tarihi, bitis_tarihi]
    );

    if (overlap.rowCount) throw Error('Bu tarihlerde araç için başka rezervasyon var.');

    let discount = 0;

    if (kampanya_id) {
      const k = await c.query(
        'SELECT * FROM kampanya WHERE kampanya_id=$1 AND kategori_id=$2 AND CURRENT_DATE BETWEEN baslangic_tarihi AND bitis_tarihi',
        [kampanya_id, v.kategori_id]
      );

      if (k.rowCount) discount = Number(k.rows[0].indirim_orani);
    }

    const total = days * Number(v.gunluk_fiyat) * (1 - discount / 100);

    const z = await c.query(
      `INSERT INTO rezervasyon(
        musteri_id,arac_id,kampanya_id,alis_sube_id,iade_sube_id,
        baslangic_tarihi,bitis_tarihi,gunluk_fiyat,depozito_tutari,toplam_ucret,durum
      )
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Beklemede') RETURNING *`,
      [req.user.id, arac_id, kampanya_id || null, alis_sube_id, iade_sube_id,
       baslangic_tarihi, bitis_tarihi, v.gunluk_fiyat, v.depozito_tutari, total]
    );

    await c.query('COMMIT');
    res.status(201).json(z.rows[0]);

  } catch (e) {
    await c.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    c.release();
  }
}));

// Rezervasyon ödemesi
app.post('/api/reservations/:id/pay', auth, allow('Müşteri'), wrap(async (req, res) => {
  const c = await pool.connect();

  try {
    await c.query('BEGIN');

    const z = (await c.query(
      'SELECT * FROM rezervasyon WHERE rezervasyon_id=$1 AND musteri_id=$2 FOR UPDATE',
      [req.params.id, req.user.id]
    )).rows[0];

    if (!z || z.durum !== 'Beklemede')
      throw Error('Ödemeye uygun rezervasyon bulunamadı.');

    if (Date.now() - new Date(z.olusturma_zamani).getTime() > 30 * 60000) {
      await c.query("UPDATE rezervasyon SET durum='İptal' WHERE rezervasyon_id=$1", [z.rezervasyon_id]);
      await c.query('COMMIT');
      return res.status(400).json({ message: '30 dakika geçtiği için rezervasyon iptal edildi.' });
    }

    await c.query(
      "INSERT INTO odeme(rezervasyon_id,odeme_turu,tutar) VALUES($1,'Kira',$2),($1,'Depozito',$3)",
      [z.rezervasyon_id, z.toplam_ucret, z.depozito_tutari]
    );

    await c.query("UPDATE rezervasyon SET durum='Onaylandı' WHERE rezervasyon_id=$1", [z.rezervasyon_id]);

    await c.query('COMMIT');
    res.json({ message: 'Simülasyon ödemesi başarılı. Rezervasyon onaylandı.' });

  } catch (e) {
    await c.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    c.release();
  }
}));

// Müşterinin rezervasyonlarını listeleme
app.get('/api/reservations/mine', auth, allow('Müşteri'), wrap(async (req, res) => {
  res.json((await query(
    'SELECT z.*,a.marka,a.model,a.plaka FROM rezervasyon z JOIN arac a USING(arac_id) WHERE musteri_id=$1 ORDER BY olusturma_zamani DESC',
    [req.user.id]
  )).rows);
}));
// Rezervasyon iptal öncesi iade hesaplama
app.get('/api/reservations/:id/cancel-preview', auth, allow('Müşteri'), wrap(async (req, res) => {
  const z = (await pool.query(
    'SELECT * FROM rezervasyon WHERE rezervasyon_id=$1 AND musteri_id=$2',
    [req.params.id, req.user.id]
  )).rows[0];

  if (!z || z.durum !== 'Onaylandı') {
    throw new Error('İptal edilebilir rezervasyon bulunamadı.');
  }

  const hours = (new Date(z.baslangic_tarihi) - new Date()) / 3600000;

  if (hours < 0) {
    throw new Error('Başlamış rezervasyon iptal edilemez.');
  }

  const kiraIadesi = hours >= 48
    ? Number(z.toplam_ucret)
    : Math.max(0, Number(z.toplam_ucret) - Number(z.gunluk_fiyat));

  res.json({
    kiraIadesi,
    depozitoIadesi: Number(z.depozito_tutari),
    toplamIade: kiraIadesi + Number(z.depozito_tutari)
  });
}));

// Rezervasyon iptali
app.post('/api/reservations/:id/cancel', auth, allow('Müşteri'), wrap(async (req, res) => {
  const c = await pool.connect();

  try {
    await c.query('BEGIN');

    const z = (await c.query(
      'SELECT * FROM rezervasyon WHERE rezervasyon_id=$1 AND musteri_id=$2 FOR UPDATE',
      [req.params.id, req.user.id]
    )).rows[0];

    if (!z || z.durum !== 'Onaylandı')
      throw Error('İptal edilebilir onaylı rezervasyon bulunamadı.');

    const hours = (new Date(z.baslangic_tarihi) - new Date()) / 3600000;

    if (hours < 0) throw Error('Başlamış rezervasyon iptal edilemez.');

    const refund = hours >= 48
      ? Number(z.toplam_ucret)
      : Math.max(0, Number(z.toplam_ucret) - Number(z.gunluk_fiyat));

    await c.query("UPDATE rezervasyon SET durum='İptal' WHERE rezervasyon_id=$1", [z.rezervasyon_id]);

    await c.query(
      "INSERT INTO odeme(rezervasyon_id,odeme_turu,tutar) VALUES($1,'İptal İadesi',$2),($1,'Depozito İadesi',$3)",
      [z.rezervasyon_id, refund, z.depozito_tutari]
    );

    await c.query('COMMIT');
    res.json({ message: 'Rezervasyon iptal edildi.', kiraIadesi: refund, depozitoIadesi: z.depozito_tutari });

  } catch (e) {
    await c.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    c.release();
  }
}));

// Personelin kendi şubesindeki bugünkü teslim ve iade listesi
app.get('/api/staff/today', auth, allow('Şube Personeli'), wrap(async (req,res) => {
  const out = await query(`
    SELECT r.rezervasyon_id,r.baslangic_tarihi,r.bitis_tarihi,r.durum,
           a.plaka,a.marka,a.model,k.ad_soyad AS musteri,
           CASE WHEN r.baslangic_tarihi::date=CURRENT_DATE THEN 'Teslim' ELSE 'İade' END AS islem
    FROM rezervasyon r JOIN arac a USING(arac_id)
    JOIN kullanici k ON k.kullanici_id=r.musteri_id
    WHERE ((r.alis_sube_id=$1 AND r.baslangic_tarihi::date=CURRENT_DATE)
       OR (r.iade_sube_id=$1 AND r.bitis_tarihi::date=CURRENT_DATE))
      AND r.durum IN ('Onaylandı','Tamamlandı')
    ORDER BY r.baslangic_tarihi`, [req.user.branchId]);
  res.json(out.rows);
}));

// Şube personeli rezervasyon görüntüleme
app.get('/api/staff/reservations/:id', auth, allow('Şube Personeli'), wrap(async (req, res) => {
  const out = await query(
    `SELECT z.*,a.plaka,a.marka,a.model,k.kategori_adi,u.ad_soyad AS musteri,
            EXISTS(SELECT 1 FROM sozlesme sc WHERE sc.rezervasyon_id=z.rezervasyon_id AND sc.durum='Aktif') AS aktif_sozlesme
     FROM rezervasyon z
     JOIN arac a USING(arac_id)
     JOIN arackategorisi k USING(kategori_id)
     JOIN kullanici u ON u.kullanici_id=z.musteri_id
     WHERE z.rezervasyon_id=$1`,
    [req.params.id]
  );

  if (!out.rowCount)
    return res.status(404).json({ message: 'Rezervasyon bulunamadı.' });

  const z = out.rows[0];

  if (req.user.branchId && z.alis_sube_id !== req.user.branchId && z.iade_sube_id !== req.user.branchId && !z.aktif_sozlesme)
    return res.status(403).json({ message: 'Bu rezervasyon şubenize ait değil.' });

  res.json(z);
}));

// Araç teslim işlemi
app.post('/api/staff/:id/deliver', auth, allow('Şube Personeli'), wrap(async (req, res) => {
  const charge = Number(req.body.sarj);

  if (!Number.isFinite(charge) || charge < 20 || charge > 100)
    return res.status(400).json({ message: 'Teslim şarjı %20-%100 arasında olmalıdır.' });

  const c = await pool.connect();

  try {
    await c.query('BEGIN');

    const z = (await c.query(
      "SELECT * FROM rezervasyon WHERE rezervasyon_id=$1 AND durum='Onaylandı' FOR UPDATE",
      [req.params.id]
    )).rows[0];

    if (!z) throw Error('Onaylı rezervasyon bulunamadı.');
    if (req.user.branchId && z.alis_sube_id !== req.user.branchId) throw Error('Teslim işlemi yalnızca alış şubesinde yapılabilir.');

    const v = (await c.query('SELECT * FROM arac WHERE arac_id=$1 FOR UPDATE', [z.arac_id])).rows[0];

    if (!v || v.durum !== 'Müsait') throw Error('Araç teslim için uygun değil.');

    await c.query(
      'INSERT INTO sozlesme(rezervasyon_id,teslim_personel_id,teslim_sarj_yuzdesi) VALUES($1,$2,$3)',
      [z.rezervasyon_id, req.user.id, charge]
    );

    await c.query("UPDATE arac SET durum='Kirada',guncel_sarj_yuzdesi=$1 WHERE arac_id=$2", [charge, z.arac_id]);

    await c.query('COMMIT');
    res.json({ message: 'Araç teslim edildi, sözleşme başlatıldı.' });

  } catch (e) {
    await c.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally {
    c.release();
  }
}));

// Depozito mahsup ve iade işlemi: hasar varsa tüm hasarlar kapatılana kadar bakiye bekletilir.
async function settleDeposit(client, reservationId) {
  const reservation = (await client.query(
    'SELECT * FROM rezervasyon WHERE rezervasyon_id=$1 FOR UPDATE', [reservationId]
  )).rows[0];
  const contract = (await client.query(
    'SELECT gecikme_ucreti,sarj_ucreti FROM sozlesme WHERE rezervasyon_id=$1', [reservationId]
  )).rows[0];
  const damages = await client.query(
    `SELECT durum,tamir_maliyeti FROM hasarkaydi WHERE sozlesme_id=(SELECT sozlesme_id FROM sozlesme WHERE rezervasyon_id=$1)`,
    [reservationId]
  );
  const hasOpenDamage = damages.rows.some(d => d.durum !== 'Kapandı' || d.tamir_maliyeti === null);
  if (hasOpenDamage) return { held: true, refund: 0, extra: 0, total: 0 };
  const repairCost = damages.rows.reduce((sum, d) => sum + Number(d.tamir_maliyeti || 0), 0);
  const charges = Number(contract.gecikme_ucreti || 0) + Number(contract.sarj_ucreti || 0) + repairCost;
  const deposit = Number(reservation.depozito_tutari || 0);
  const refund = Math.max(0, deposit - charges);
  const extra = Math.max(0, charges - deposit);
  const alreadySettled = await client.query(
    "SELECT 1 FROM odeme WHERE rezervasyon_id=$1 AND odeme_turu IN ('Depozito İadesi','Ek Ücret') AND odeme_yontemi LIKE 'Depozito Mahsubu%'",
    [reservationId]
  );
  if (!alreadySettled.rowCount) {
    if (charges > 0) await client.query(
      "INSERT INTO odeme(rezervasyon_id,odeme_turu,odeme_yontemi,tutar) VALUES($1,'Ek Ücret',$2,$3)",
      [reservationId, extra > 0 ? 'Depozito Mahsubu + Kart (simülasyon)' : 'Depozito Mahsubu', charges]
    );
    if (refund > 0) await client.query(
      "INSERT INTO odeme(rezervasyon_id,odeme_turu,odeme_yontemi,tutar) VALUES($1,'Depozito İadesi','Depozito Mahsubu',$2)",
      [reservationId, refund]
    );
  }
  return { held: false, refund, extra, total: charges };
}

// Araç iade işlemi
app.post('/api/staff/:id/return', auth, allow('Şube Personeli'), wrap(async (req, res) => {
  const returned = Number(req.body.sarj);
  const damage = Boolean(req.body.hasar);
  const description = String(req.body.aciklama || '').trim();
  if (!Number.isFinite(returned) || returned < 0 || returned > 100)
    return res.status(400).json({ message: 'İade şarjı %0-%100 arasında olmalıdır.' });
  if (damage && !description) return res.status(400).json({ message: 'Hasar açıklaması zorunludur.' });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const z = (await c.query(
      `SELECT z.*,s.sozlesme_id,s.teslim_sarj_yuzdesi,s.durum AS soz_durum
       FROM rezervasyon z JOIN sozlesme s USING(rezervasyon_id)
       WHERE z.rezervasyon_id=$1 FOR UPDATE`, [req.params.id]
    )).rows[0];
    if (!z || z.soz_durum !== 'Aktif') throw Error('Aktif sözleşme bulunamadı.');
    const fee = chargeFee(z.teslim_sarj_yuzdesi, returned);
    const late = lateFee(z.gunluk_fiyat, z.bitis_tarihi, new Date());
    await c.query(
      "UPDATE sozlesme SET iade_personel_id=$1,iade_zamani=NOW(),iade_sarj_yuzdesi=$2,gecikme_ucreti=$3,sarj_ucreti=$4,durum='Tamamlandı' WHERE sozlesme_id=$5",
      [req.user.id, returned, late, fee, z.sozlesme_id]
    );
    if (damage) {
      await c.query(
        'INSERT INTO hasarkaydi(sozlesme_id,arac_id,kaydeden_id,hasar_aciklamasi) VALUES($1,$2,$3,$4)',
        [z.sozlesme_id, z.arac_id, req.user.id, description]
      );
      await c.query("UPDATE arac SET durum='Hasarlı',guncel_sarj_yuzdesi=$1,sube_id=$2 WHERE arac_id=$3", [returned, req.user.branchId || z.iade_sube_id, z.arac_id]);
    } else {
      await c.query("UPDATE arac SET durum='Müsait',guncel_sarj_yuzdesi=$1,sube_id=$2 WHERE arac_id=$3", [returned, req.user.branchId || z.iade_sube_id, z.arac_id]);
    }
    await c.query("UPDATE rezervasyon SET durum='Tamamlandı' WHERE rezervasyon_id=$1", [z.rezervasyon_id]);
    const settlement = damage ? { held: true, refund: 0, extra: 0, total: fee + late } : await settleDeposit(c, z.rezervasyon_id);
    await c.query('COMMIT');
    res.json({
      message: damage ? 'İade tamamlandı. Hasar maliyeti girilene kadar depozito bekletilecek.' : 'İade tamamlandı; depozito mahsup ve iade işlemi yapıldı.',
      sarjUcreti: fee, gecikmeUcreti: late, ekUcret: settlement.extra,
      mahsupEdilen: settlement.total, depozitoIadesi: settlement.refund, depozitoBeklemede: settlement.held
    });
  } catch (e) {
    await c.query('ROLLBACK');
    res.status(400).json({ message: e.message });
  } finally { c.release(); }
}));

app.post('/api/fleet/vehicles', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const {kategori_id,sube_id,plaka,marka,model,model_yili,batarya_kapasitesi_kwh,menzil_km,guncel_sarj_yuzdesi}=req.body;
  if(!kategori_id||!sube_id||!plaka||!marka||!model||!menzil_km) return res.status(400).json({message:'Kategori, şube, plaka, marka, model ve menzil zorunludur.'});
  const charge=Number(guncel_sarj_yuzdesi ?? 100);
  if(charge<0||charge>100) return res.status(400).json({message:'Şarj seviyesi 0-100 arasında olmalıdır.'});
  const out=await query(`INSERT INTO arac(kategori_id,sube_id,plaka,marka,model,model_yili,batarya_kapasitesi_kwh,menzil_km,guncel_sarj_yuzdesi)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,[kategori_id,sube_id,plaka.toUpperCase(),marka,model,model_yili||null,batarya_kapasitesi_kwh||null,menzil_km,charge]);
  res.status(201).json(out.rows[0]);
}));

app.patch('/api/fleet/vehicles/:id', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const allowed = ['Müsait','Kirada','Bakımda','Hasarlı'];
  const { kategori_id, sube_id, plaka, marka, model, model_yili, batarya_kapasitesi_kwh, menzil_km, guncel_sarj_yuzdesi, durum } = req.body;
  if (durum !== undefined && !allowed.includes(durum)) return res.status(400).json({message:'Geçersiz araç durumu.'});
  if (guncel_sarj_yuzdesi !== undefined && (Number(guncel_sarj_yuzdesi)<0 || Number(guncel_sarj_yuzdesi)>100)) return res.status(400).json({message:'Şarj seviyesi 0-100 arasında olmalıdır.'});
  const out = await query(`UPDATE arac SET kategori_id=COALESCE($1,kategori_id),sube_id=COALESCE($2,sube_id),plaka=COALESCE($3,plaka),marka=COALESCE($4,marka),model=COALESCE($5,model),model_yili=COALESCE($6,model_yili),batarya_kapasitesi_kwh=COALESCE($7,batarya_kapasitesi_kwh),menzil_km=COALESCE($8,menzil_km),guncel_sarj_yuzdesi=COALESCE($9,guncel_sarj_yuzdesi),durum=COALESCE($10,durum) WHERE arac_id=$11 RETURNING *`,
    [kategori_id??null,sube_id??null,plaka?.toUpperCase()??null,marka??null,model??null,model_yili??null,batarya_kapasitesi_kwh??null,menzil_km??null,guncel_sarj_yuzdesi??null,durum??null,req.params.id]);
  if (!out.rowCount) return res.status(404).json({message:'Araç bulunamadı.'});
  res.json(out.rows[0]);
}));

app.get('/api/fleet/maintenance', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const out = await query(`SELECT b.*,a.plaka,a.marka,a.model FROM bakimkaydi b JOIN arac a USING(arac_id) ORDER BY b.bakim_id DESC`);
  res.json(out.rows);
}));
app.get('/api/fleet/damages', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const out = await query(`SELECT h.*,a.plaka,a.marka,a.model FROM hasarkaydi h JOIN arac a USING(arac_id) ORDER BY h.hasar_id DESC`);
  res.json(out.rows);
}));
app.get('/api/admin/categories', auth, allow('Yönetici'), wrap(async (req,res) => res.json((await query('SELECT * FROM arackategorisi ORDER BY kategori_id')).rows)));
app.get('/api/admin/branches', auth, allow('Yönetici'), wrap(async (req,res) => res.json((await query('SELECT * FROM sube ORDER BY sube_id')).rows)));
app.get('/api/admin/roles', auth, allow('Yönetici'), wrap(async (req,res) => res.json((await query('SELECT * FROM rol ORDER BY rol_id')).rows)));
app.get('/api/admin/campaigns', auth, allow('Yönetici'), wrap(async (req,res) => res.json((await query(`SELECT k.*,c.kategori_adi FROM kampanya k JOIN arackategorisi c USING(kategori_id) ORDER BY kampanya_id DESC`)).rows)));
app.post('/api/admin/branches', auth, allow('Yönetici'), wrap(async (req,res) => {
 const {sube_adi,sehir,adres,telefon}=req.body;
 if(!sube_adi||!sehir) return res.status(400).json({message:'Şube adı ve şehir zorunludur.'});
 const out=await query('INSERT INTO sube(sube_adi,sehir,adres,telefon) VALUES($1,$2,$3,$4) RETURNING *',[sube_adi,sehir,adres||null,telefon||null]);
 res.status(201).json(out.rows[0]);
}));
app.patch('/api/admin/branches/:id', auth, allow('Yönetici'), wrap(async (req,res) => {
 const {sube_adi,sehir,adres,telefon}=req.body;
 const out=await query('UPDATE sube SET sube_adi=COALESCE($1,sube_adi),sehir=COALESCE($2,sehir),adres=COALESCE($3,adres),telefon=COALESCE($4,telefon) WHERE sube_id=$5 RETURNING *',[sube_adi,sehir,adres,telefon,req.params.id]);
 if(!out.rowCount) return res.status(404).json({message:'Şube bulunamadı.'}); res.json(out.rows[0]);
}));

app.post('/api/maintenance', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const {arac_id,bakim_turu,baslangic_tarihi,bitis_tarihi,maliyet,aciklama}=req.body;
  const c=await pool.connect();
  try {
    await c.query('BEGIN');
    const v=(await c.query('SELECT * FROM arac WHERE arac_id=$1 FOR UPDATE',[arac_id])).rows[0];
    if(!v||v.durum==='Kirada') throw Error('Kiradaki veya bulunamayan araç için bakım planlanamaz.');
    const b=await c.query(`INSERT INTO bakimkaydi(arac_id,sorumlu_id,bakim_turu,baslangic_tarihi,bitis_tarihi,maliyet,aciklama)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [arac_id,req.user.id,bakim_turu,baslangic_tarihi,bitis_tarihi,maliyet,aciklama]);
    await c.query("UPDATE arac SET durum='Bakımda' WHERE arac_id=$1",[arac_id]);
    await c.query('COMMIT'); res.status(201).json(b.rows[0]);
  } catch(e) { await c.query('ROLLBACK'); res.status(400).json({message:e.message}); }
  finally { c.release(); }
}));

app.patch('/api/fleet/maintenance/:id/complete', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const b=(await query('UPDATE bakimkaydi SET bitis_tarihi=COALESCE(bitis_tarihi,CURRENT_DATE) WHERE bakim_id=$1 RETURNING arac_id',[req.params.id])).rows[0];
  if(!b) return res.status(404).json({message:'Bakım kaydı bulunamadı.'});
  await query("UPDATE arac SET durum='Müsait' WHERE arac_id=$1 AND durum='Bakımda'",[b.arac_id]);
  res.json({message:'Bakım tamamlandı.'});
}));

app.post('/api/fleet/damages', auth, allow('Filo Sorumlusu','Şube Personeli'), wrap(async (req,res) => {
  const {arac_id,sozlesme_id,hasar_aciklamasi}=req.body;
  if(!arac_id||!hasar_aciklamasi) return res.status(400).json({message:'Araç ve hasar açıklaması zorunludur.'});
  const out=await query('INSERT INTO hasarkaydi(arac_id,sozlesme_id,kaydeden_id,hasar_aciklamasi) VALUES($1,$2,$3,$4) RETURNING *',[arac_id,sozlesme_id||null,req.user.id,hasar_aciklamasi]);
  await query("UPDATE arac SET durum='Hasarlı' WHERE arac_id=$1",[arac_id]);
  res.status(201).json(out.rows[0]);
}));

app.patch('/api/fleet/damages/:id', auth, allow('Filo Sorumlusu'), wrap(async (req,res) => {
  const {tamir_maliyeti,durum}=req.body;
  if(!['Açık','Tamirde','Kapandı'].includes(durum)) return res.status(400).json({message:'Geçersiz hasar durumu.'});
  const out=await query('UPDATE hasarkaydi SET tamir_maliyeti=$1,durum=$2 WHERE hasar_id=$3 RETURNING *',[tamir_maliyeti,durum,req.params.id]);
  if(!out.rowCount) return res.status(404).json({message:'Hasar kaydı bulunamadı.'});
  const openDamage = await query("SELECT 1 FROM hasarkaydi WHERE arac_id=$1 AND durum IN ('Açık','Tamirde') LIMIT 1",[out.rows[0].arac_id]);
  await query("UPDATE arac SET durum=$1 WHERE arac_id=$2",[openDamage.rowCount?'Hasarlı':'Müsait',out.rows[0].arac_id]);
  let settlement = null;
  if (durum === 'Kapandı' && out.rows[0].sozlesme_id) {
    const c = await pool.connect();
    try { await c.query('BEGIN'); const reservationId = (await c.query('SELECT rezervasyon_id FROM sozlesme WHERE sozlesme_id=$1',[out.rows[0].sozlesme_id])).rows[0]?.rezervasyon_id; if (reservationId) settlement = await settleDeposit(c,reservationId); await c.query('COMMIT'); }
    catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  res.json({ ...out.rows[0], settlement });
}));

app.get('/api/admin/dashboard', auth, allow('Yönetici'), wrap(async (req,res) => {
  const income=await query(`SELECT COALESCE(SUM(CASE WHEN odeme_turu IN ('Kira','Ek Ücret') THEN tutar WHEN odeme_turu='İptal İadesi' THEN -tutar ELSE 0 END),0) AS gelir FROM odeme WHERE durum='Başarılı' AND date_trunc('month',odeme_zamani)=date_trunc('month',CURRENT_DATE)`);
  const fleet=await query(`SELECT COUNT(*)::int AS toplam FROM arac`);
  const occupancy=await query(`SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (LEAST(COALESCE(s.iade_zamani,NOW()),date_trunc('month',CURRENT_DATE)+INTERVAL '1 month')-GREATEST(s.teslim_zamani,date_trunc('month',CURRENT_DATE))))/86400),0) AS arac_gun FROM sozlesme s WHERE s.teslim_zamani < date_trunc('month',CURRENT_DATE)+INTERVAL '1 month' AND COALESCE(s.iade_zamani,NOW()) > date_trunc('month',CURRENT_DATE)`);
  const damages=await query("SELECT COUNT(*)::int AS acik FROM hasarkaydi WHERE durum IN ('Açık','Tamirde')");
  const monthly=await query(`SELECT to_char(m.month_start,'YYYY-MM') AS ay, COALESCE(SUM(CASE WHEN o.odeme_turu IN ('Kira','Ek Ücret') THEN o.tutar WHEN o.odeme_turu='İptal İadesi' THEN -o.tutar ELSE 0 END),0) AS gelir FROM (SELECT date_trunc('month',CURRENT_DATE)-(n * INTERVAL '1 month') AS month_start FROM generate_series(5,0,-1) n) m LEFT JOIN odeme o ON date_trunc('month',o.odeme_zamani)=m.month_start AND o.durum='Başarılı' GROUP BY m.month_start ORDER BY m.month_start`);
  const total=fleet.rows[0].toplam||0; const days=new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate();
  const occupancyRate=total?Number((Number(occupancy.rows[0].arac_gun)/(total*days)*100).toFixed(1)):0;
  res.json({aylikGelir:Number(income.rows[0].gelir),doluluk:occupancyRate,acikHasar:damages.rows[0].acik,toplamArac:total,aylikTrend:monthly.rows.map(x=>({ay:x.ay,gelir:Number(x.gelir)}))});
}));

app.post('/api/admin/users', auth, allow('Yönetici'), wrap(async (req,res) => {
  const { ad_soyad, eposta, sifre, telefon, rol_id, sube_id } = req.body;
  if (!ad_soyad || !eposta || !sifre || sifre.length < 8 || !/\d/.test(sifre) || !rol_id)
    return res.status(400).json({ message: 'Ad soyad, e-posta, rol ve en az 8 karakterli/rakam içeren şifre zorunludur.' });
  const role = await query('SELECT rol_adi FROM rol WHERE rol_id=$1', [rol_id]);
  if (!role.rowCount) return res.status(400).json({ message: 'Geçersiz rol.' });
  const hash = await bcrypt.hash(sifre, 10);
  const out = await query(
    `INSERT INTO kullanici(rol_id,sube_id,ad_soyad,eposta,sifre_hash,telefon)
     VALUES($1,$2,$3,LOWER($4),$5,$6) RETURNING kullanici_id,ad_soyad,eposta,aktif_mi`,
    [rol_id, sube_id || null, ad_soyad, eposta, hash, telefon || null]
  );
  res.status(201).json(out.rows[0]);
}));

app.get('/api/admin/users', auth, allow('Yönetici'), wrap(async (req,res) =>
  res.json((await query('SELECT k.kullanici_id,k.ad_soyad,k.eposta,k.telefon,k.aktif_mi,r.rol_adi,s.sube_adi FROM kullanici k JOIN rol r USING(rol_id) LEFT JOIN sube s USING(sube_id) ORDER BY kullanici_id DESC')).rows)
));

// Yönetici: Tüm rezervasyonları listele
app.get('/api/admin/reservations', auth, allow('Yönetici'), wrap(async (req, res) => {
    const out = await query(`
        SELECT
            r.rezervasyon_id,
            k.ad_soyad,
            a.marka,
            a.model,
            a.plaka,
            r.baslangic_tarihi,
            r.bitis_tarihi,
            r.toplam_ucret,
            r.durum
        FROM rezervasyon r
        JOIN kullanici k ON k.kullanici_id = r.musteri_id
        JOIN arac a ON a.arac_id = r.arac_id
        ORDER BY r.rezervasyon_id DESC
    `);

    res.json(out.rows);
}));

app.patch('/api/admin/users/:id', auth, allow('Yönetici'), wrap(async (req,res) => {
  const {aktif_mi,rol_id}=req.body;
  if (rol_id !== undefined && !(await query('SELECT 1 FROM rol WHERE rol_id=$1',[rol_id])).rowCount) return res.status(400).json({message:'Geçersiz rol.'});
  const out=await query('UPDATE kullanici SET aktif_mi=COALESCE($1,aktif_mi),rol_id=COALESCE($2,rol_id) WHERE kullanici_id=$3 RETURNING kullanici_id,ad_soyad,eposta,aktif_mi',[aktif_mi??null,rol_id??null,req.params.id]);
  if(!out.rowCount) return res.status(404).json({message:'Kullanıcı bulunamadı.'});
  res.json(out.rows[0]);
}));

app.patch('/api/admin/categories/:id', auth, allow('Yönetici'), wrap(async (req,res) => {
  const {gunluk_fiyat,depozito_tutari}=req.body;
  if(Number(gunluk_fiyat)<0||Number(depozito_tutari)<3000||Number(depozito_tutari)>10000)
    return res.status(400).json({message:'Fiyat negatif olamaz; depozito 3.000-10.000 TL arasında olmalıdır.'});
  const out=await query('UPDATE arackategorisi SET gunluk_fiyat=$1,depozito_tutari=$2 WHERE kategori_id=$3 RETURNING *',[gunluk_fiyat,depozito_tutari,req.params.id]);
  if(!out.rowCount) return res.status(404).json({message:'Kategori bulunamadı.'});
  res.json(out.rows[0]);
}));

app.post('/api/admin/campaigns', auth, allow('Yönetici'), wrap(async (req,res) => {
  const {kategori_id,kampanya_adi,indirim_orani,baslangic_tarihi,bitis_tarihi}=req.body;
  if(Number(indirim_orani)<1||Number(indirim_orani)>50) return res.status(400).json({message:'İndirim %1-%50 arasında olmalı.'});
  const out=await query('INSERT INTO kampanya(kategori_id,kampanya_adi,indirim_orani,baslangic_tarihi,bitis_tarihi) VALUES($1,$2,$3,$4,$5) RETURNING *',[kategori_id,kampanya_adi,indirim_orani,baslangic_tarihi,bitis_tarihi]);
  res.status(201).json(out.rows[0]);
}));

app.get('/api/admin/reports.csv', auth, allow('Yönetici'), wrap(async (req,res) => {
  const { from, to, branch, category } = req.query;
  const out = await query(`
    SELECT o.odeme_id,o.rezervasyon_id,o.odeme_turu,o.tutar,o.odeme_zamani,
           s.sube_adi,k.kategori_adi,a.plaka
    FROM odeme o
    JOIN rezervasyon r ON r.rezervasyon_id=o.rezervasyon_id
    JOIN arac a ON a.arac_id=r.arac_id
    JOIN arackategorisi k ON k.kategori_id=a.kategori_id
    JOIN sube s ON s.sube_id=r.alis_sube_id
    WHERE o.odeme_zamani::date BETWEEN COALESCE($1::date,'2000-01-01') AND COALESCE($2::date,CURRENT_DATE)
      AND ($3::int IS NULL OR r.alis_sube_id=$3)
      AND ($4::int IS NULL OR a.kategori_id=$4)
    ORDER BY o.odeme_zamani DESC`, [from || null, to || null, branch || null, category || null]);
  const esc = v => `"${String(v ?? '').replaceAll('"','""')}"`;
  const csv = ['odeme_id,rezervasyon_id,odeme_turu,tutar,odeme_zamani,sube,kategori,plaka',
    ...out.rows.map(x => [x.odeme_id,x.rezervasyon_id,esc(x.odeme_turu),x.tutar,x.odeme_zamani.toISOString(),esc(x.sube_adi),esc(x.kategori_adi),esc(x.plaka)].join(','))].join('\n');
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename=evkirala-rapor.csv');
  res.send('\uFEFF'+csv);
}));

app.get('/api/fleet/vehicles', auth, allow('Filo Sorumlusu','Yönetici'), wrap(async (req,res) => {
  const out = await query(`
    SELECT a.arac_id, a.plaka, a.marka, a.model,
           k.kategori_adi, s.sube_adi,
           a.guncel_sarj_yuzdesi, a.durum
    FROM arac a
    JOIN arackategorisi k USING (kategori_id)
    JOIN sube s USING (sube_id)
    ORDER BY a.arac_id
  `);
  res.json(out.rows);
}));

// İK-06 ve İK-18: ödeme bekleyen rezervasyonları ve gelmeyen müşterileri otomatik kapat.
async function expireReservations() {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(`UPDATE rezervasyon SET durum='İptal' WHERE durum='Beklemede' AND olusturma_zamani < NOW()-INTERVAL '30 minutes'`);
    const missed = await c.query(`
      SELECT r.* FROM rezervasyon r
      WHERE r.durum='Onaylandı' AND r.baslangic_tarihi < NOW()-INTERVAL '2 hours'
        AND NOT EXISTS(SELECT 1 FROM sozlesme s WHERE s.rezervasyon_id=r.rezervasyon_id)
      FOR UPDATE`);
    for (const r of missed.rows) {
      const refund = Math.max(0, Number(r.toplam_ucret)-Number(r.gunluk_fiyat));
      await c.query("UPDATE rezervasyon SET durum='İptal' WHERE rezervasyon_id=$1",[r.rezervasyon_id]);
      await c.query("INSERT INTO odeme(rezervasyon_id,odeme_turu,tutar) VALUES($1,'İptal İadesi',$2),($1,'Depozito İadesi',$3)",[r.rezervasyon_id,refund,r.depozito_tutari]);
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); console.error('Rezervasyon zaman aşımı kontrolü:',e.message); }
  finally { c.release(); }
}
setInterval(() => expireReservations().catch(e => console.error('Rezervasyon kontrolü başlatılamadı:',e.message)), 60 * 1000);
expireReservations().catch(e => console.error('Rezervasyon kontrolü başlatılamadı:',e.message));

app.use((err,req,res,next) => {
  console.error(err);
  res.status(500).json({message:'Sunucu hatası.',detail:process.env.NODE_ENV==='development'?err.message:undefined});
});

const port=process.env.PORT||5000;
app.listen(port,()=>console.log(`EVKirala API ${port} portunda çalışıyor.`));
