INSERT INTO rol(rol_adi) VALUES
('Müşteri'),('Şube Personeli'),('Filo Sorumlusu'),('Yönetici')
ON CONFLICT (rol_adi) DO NOTHING;

INSERT INTO sube(sube_adi,sehir,adres,telefon)
SELECT 'İzmit Merkez','Kocaeli','Ömerağa Mahallesi, İzmit','0262 000 00 01'
WHERE NOT EXISTS (SELECT 1 FROM sube WHERE sube_adi='İzmit Merkez');

INSERT INTO arackategorisi(kategori_adi,gunluk_fiyat,depozito_tutari) VALUES
('Ekonomi',1100,3000),('Konfor',1400,4000),('SUV',1800,5000),('Premium',3200,10000)
ON CONFLICT (kategori_adi) DO NOTHING;

-- Geliştirme demo hesapları. Dört hesabın da şifresi: password
INSERT INTO kullanici(rol_id,sube_id,ad_soyad,eposta,sifre_hash,telefon,dogum_tarihi,ehliyet_no,ehliyet_alis_tarihi,ehliyet_bitis_tarihi)
SELECT r.rol_id, CASE WHEN r.rol_adi='Müşteri' THEN NULL ELSE s.sube_id END,
       d.ad,d.email,'$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy','05000000000','1995-01-01','DEMO12345','2015-01-01','2035-01-01'
FROM (VALUES
 ('Yönetici','Sistem Yöneticisi','admin@evkirala.com'),
 ('Müşteri','Demo Müşteri','musteri@evkirala.com'),
 ('Şube Personeli','Şube Personeli','personel@evkirala.com'),
 ('Filo Sorumlusu','Filo Sorumlusu','filo@evkirala.com')
) AS d(role,ad,email)
JOIN rol r ON r.rol_adi=d.role
CROSS JOIN (SELECT sube_id FROM sube WHERE sube_adi='İzmit Merkez' LIMIT 1) s
WHERE NOT EXISTS (SELECT 1 FROM kullanici k WHERE k.eposta=d.email);

INSERT INTO arac(kategori_id,sube_id,plaka,marka,model,model_yili,batarya_kapasitesi_kwh,menzil_km,guncel_sarj_yuzdesi,durum)
SELECT k.kategori_id,s.sube_id,v.plaka,v.marka,v.model,v.yil,v.batarya,v.menzil,v.sarj,'Müsait'
FROM (VALUES
 ('Ekonomi','41 EV 101','Renault','Zoe',2023,52.0,395,95),
 ('Konfor','41 EV 202','Tesla','Model 3',2024,60.0,510,88),
 ('SUV','41 EV 303','Hyundai','Kona Electric',2023,64.0,484,76),
 ('Premium','41 EV 404','BMW','i4',2024,81.0,590,100)
) AS v(kategori,plaka,marka,model,yil,batarya,menzil,sarj)
JOIN arackategorisi k ON k.kategori_adi=v.kategori
CROSS JOIN (SELECT sube_id FROM sube WHERE sube_adi='İzmit Merkez' LIMIT 1) s
WHERE NOT EXISTS (SELECT 1 FROM arac a WHERE a.plaka=v.plaka);
