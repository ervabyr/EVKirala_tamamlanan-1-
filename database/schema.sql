CREATE TABLE IF NOT EXISTS rol (
  rol_id SERIAL PRIMARY KEY,
  rol_adi VARCHAR(30) NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS sube (
  sube_id SERIAL PRIMARY KEY,
  sube_adi VARCHAR(50) NOT NULL,
  sehir VARCHAR(30) NOT NULL,
  adres VARCHAR(200),
  telefon VARCHAR(15)
);
CREATE TABLE IF NOT EXISTS kullanici (
  kullanici_id SERIAL PRIMARY KEY,
  rol_id INT NOT NULL REFERENCES rol(rol_id),
  sube_id INT REFERENCES sube(sube_id),
  ad_soyad VARCHAR(80) NOT NULL,
  eposta VARCHAR(100) NOT NULL UNIQUE,
  sifre_hash VARCHAR(255) NOT NULL,
  telefon VARCHAR(15),
  dogum_tarihi DATE,
  ehliyet_no VARCHAR(20),
  ehliyet_alis_tarihi DATE,
  ehliyet_bitis_tarihi DATE,
  hatali_giris_sayisi INT NOT NULL DEFAULT 0,
  kilit_bitis_zamani TIMESTAMP,
  sifre_sifirlama_token_hash VARCHAR(255),
  token_bitis_zamani TIMESTAMP,
  aktif_mi BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS arackategorisi (
  kategori_id SERIAL PRIMARY KEY,
  kategori_adi VARCHAR(30) NOT NULL UNIQUE,
  gunluk_fiyat NUMERIC(10,2) NOT NULL CHECK (gunluk_fiyat >= 0),
  depozito_tutari NUMERIC(10,2) NOT NULL CHECK (depozito_tutari BETWEEN 3000 AND 10000)
);
CREATE TABLE IF NOT EXISTS arac (
  arac_id SERIAL PRIMARY KEY,
  kategori_id INT NOT NULL REFERENCES arackategorisi(kategori_id),
  sube_id INT NOT NULL REFERENCES sube(sube_id),
  plaka VARCHAR(10) NOT NULL UNIQUE,
  marka VARCHAR(30) NOT NULL,
  model VARCHAR(30) NOT NULL,
  model_yili INT,
  batarya_kapasitesi_kwh NUMERIC(5,1),
  menzil_km INT NOT NULL,
  guncel_sarj_yuzdesi INT NOT NULL CHECK (guncel_sarj_yuzdesi BETWEEN 0 AND 100),
  durum VARCHAR(15) NOT NULL DEFAULT 'Müsait' CHECK (durum IN ('Müsait','Kirada','Bakımda','Hasarlı')),
  sonraki_bakim_tarihi DATE
);
CREATE TABLE IF NOT EXISTS kampanya (
  kampanya_id SERIAL PRIMARY KEY,
  kategori_id INT NOT NULL REFERENCES arackategorisi(kategori_id),
  kampanya_adi VARCHAR(60) NOT NULL,
  indirim_orani NUMERIC(4,1) NOT NULL CHECK (indirim_orani BETWEEN 1 AND 50),
  baslangic_tarihi DATE NOT NULL,
  bitis_tarihi DATE NOT NULL CHECK (bitis_tarihi >= baslangic_tarihi)
);
CREATE TABLE IF NOT EXISTS rezervasyon (
  rezervasyon_id SERIAL PRIMARY KEY,
  musteri_id INT NOT NULL REFERENCES kullanici(kullanici_id),
  arac_id INT NOT NULL REFERENCES arac(arac_id),
  kampanya_id INT REFERENCES kampanya(kampanya_id),
  alis_sube_id INT NOT NULL REFERENCES sube(sube_id),
  iade_sube_id INT NOT NULL REFERENCES sube(sube_id),
  baslangic_tarihi TIMESTAMP NOT NULL,
  bitis_tarihi TIMESTAMP NOT NULL CHECK (bitis_tarihi > baslangic_tarihi),
  gunluk_fiyat NUMERIC(10,2) NOT NULL,
  depozito_tutari NUMERIC(10,2) NOT NULL,
  toplam_ucret NUMERIC(10,2) NOT NULL,
  durum VARCHAR(15) NOT NULL DEFAULT 'Beklemede' CHECK (durum IN ('Beklemede','Onaylandı','İptal','Tamamlandı')),
  olusturma_zamani TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS sozlesme (
  sozlesme_id SERIAL PRIMARY KEY,
  rezervasyon_id INT NOT NULL UNIQUE REFERENCES rezervasyon(rezervasyon_id),
  teslim_personel_id INT NOT NULL REFERENCES kullanici(kullanici_id),
  iade_personel_id INT REFERENCES kullanici(kullanici_id),
  teslim_zamani TIMESTAMP NOT NULL DEFAULT NOW(),
  iade_zamani TIMESTAMP,
  teslim_sarj_yuzdesi INT CHECK (teslim_sarj_yuzdesi BETWEEN 0 AND 100),
  iade_sarj_yuzdesi INT CHECK (iade_sarj_yuzdesi BETWEEN 0 AND 100),
  gecikme_ucreti NUMERIC(10,2) NOT NULL DEFAULT 0,
  sarj_ucreti NUMERIC(10,2) NOT NULL DEFAULT 0,
  durum VARCHAR(15) NOT NULL DEFAULT 'Aktif' CHECK (durum IN ('Aktif','Tamamlandı'))
);
CREATE TABLE IF NOT EXISTS odeme (
  odeme_id SERIAL PRIMARY KEY,
  rezervasyon_id INT NOT NULL REFERENCES rezervasyon(rezervasyon_id),
  odeme_turu VARCHAR(20) NOT NULL CHECK (odeme_turu IN ('Kira','Depozito','Depozito İadesi','Ek Ücret','İptal İadesi')),
  odeme_yontemi VARCHAR(50) NOT NULL DEFAULT 'Kart (simülasyon)',
  tutar NUMERIC(10,2) NOT NULL CHECK (tutar >= 0),
  odeme_zamani TIMESTAMP NOT NULL DEFAULT NOW(),
  durum VARCHAR(15) NOT NULL DEFAULT 'Başarılı' CHECK (durum IN ('Başarılı','Başarısız'))
);
CREATE TABLE IF NOT EXISTS bakimkaydi (
  bakim_id SERIAL PRIMARY KEY,
  arac_id INT NOT NULL REFERENCES arac(arac_id),
  sorumlu_id INT NOT NULL REFERENCES kullanici(kullanici_id),
  bakim_turu VARCHAR(30) NOT NULL,
  baslangic_tarihi DATE NOT NULL,
  bitis_tarihi DATE,
  maliyet NUMERIC(10,2),
  aciklama VARCHAR(300)
);
CREATE TABLE IF NOT EXISTS hasarkaydi (
  hasar_id SERIAL PRIMARY KEY,
  sozlesme_id INT REFERENCES sozlesme(sozlesme_id),
  arac_id INT NOT NULL REFERENCES arac(arac_id),
  kaydeden_id INT NOT NULL REFERENCES kullanici(kullanici_id),
  hasar_aciklamasi VARCHAR(500) NOT NULL,
  foto_yolu VARCHAR(255),
  tamir_maliyeti NUMERIC(10,2),
  durum VARCHAR(15) NOT NULL DEFAULT 'Açık' CHECK (durum IN ('Açık','Tamirde','Kapandı')),
  kayit_tarihi TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rezervasyon_arac_tarih ON rezervasyon(arac_id, baslangic_tarihi, bitis_tarihi);
CREATE INDEX IF NOT EXISTS idx_arac_durum ON arac(durum);
CREATE INDEX IF NOT EXISTS idx_odeme_tarih ON odeme(odeme_zamani);
