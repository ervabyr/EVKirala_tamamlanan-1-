-- Mevcut veritabanlarında depozito mahsup yönteminin uzun metnini saklayabilmek için
ALTER TABLE odeme ALTER COLUMN odeme_yontemi TYPE VARCHAR(50);
