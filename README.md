# EVKirala – Elektrikli Araç Kiralama ve Filo Yönetim Sistemi

Bu proje, yüklenen 27 sayfalık EVKirala SRS dokümanına göre hazırlanmış React + Node.js/Express + PostgreSQL başlangıç uygulamasıdır.

## Teknolojiler
- Frontend: React + Vite
- Backend: Node.js + Express
- Veritabanı: PostgreSQL
- Kimlik doğrulama: JWT + bcrypt
- Ödeme: Gerçek banka bağlantısı olmayan simülasyon

## Kurulum
1. PostgreSQL'de `evkirala` veritabanı oluşturun.
2. `database/schema.sql` dosyasını, ardından `database/seed.sql` dosyasını çalıştırın.
3. `server/.env.example` dosyasını `.env` olarak kopyalayın ve bağlantı bilgilerini düzenleyin.
4. Backend:
   ```bash
   cd server
   npm install
   npm run dev
   ```
5. Yeni terminalde frontend:
   ```bash
   cd client
   npm install
   npm run dev
   ```
6. Tarayıcıda `http://localhost:5173` adresini açın.

## Demo hesapları
- Yönetici: `admin@evkirala.com` / `password`
- Müşteri: `musteri@evkirala.com` / `password`
- Şube personeli: `personel@evkirala.com` / `password`
- Filo sorumlusu: `filo@evkirala.com` / `password`

Demo hesapları geliştirme içindir. Gerçek kullanım öncesinde şifreleri ve JWT anahtarını değiştirin.

## Not
SRS'de belirtilen 11 tablo ve rol yapısı korunmuştur. Bu paket, ders projesini geliştirmeye başlamak için çalışan bir temel sunar; canlıya almadan önce test, güvenlik sertleştirmesi ve tüm iş kurallarının uçtan uca doğrulanması gerekir.

## 13 Aralık 2026 - Arayüz ve API güncellemesi
- Filo ekranına araç ekleme, bakım planlama/tamamlama ve hasar kaydı/maliyet/durum yönetimi eklendi.
- Yönetim ekranına kullanıcı rolü/aktiflik güncelleme, kategori fiyatı/depozito güncelleme, kampanya oluşturma, şube ekleme, rezervasyon listesi ve CSV rapor indirme eklendi.
- Filo bakım/hasar listeleme, araç ekleme ve yönetici listeleme API uçları eklendi.
- Yönetici rezervasyon sorgusundaki müşteri FK alanı `musteri_id` olarak düzeltildi.

Not: Gerçek banka entegrasyonu değil, SRS'de belirtildiği gibi ödeme simülasyonu kullanılır. Uygulamayı çalıştırmadan önce `.env` dosyasındaki PostgreSQL bağlantısı ve JWT_SECRET değerlerini kendi ortamınıza göre kontrol edin.

## Güncelleme notu
Mevcut PostgreSQL veritabanında yeni depozito mahsup akışı için `database/migrations/001_expand_payment_method.sql` dosyasını bir kez çalıştırın. Yeni kurulumda güncel `database/schema.sql` yeterlidir.

## Güncellenen işlevler
- Müşteri kayıt ve profil düzenleme; araçları şube/tarih/kategori/marka/fiyat/menzil ile filtreleme.
- Rezervasyon özeti ve ödeme onayı simülasyonu; iptal öncesi iade tutarı önizlemesi.
- Personel için bugünkü teslim/iade listesi; şube bazlı teslim ve iade kontrolü.
- Filo için araç ekleme/düzenleme, şarj güncelleme, bakım planlama/tamamlama ve hasar takibi.
- Yönetici için kullanıcı oluşturma ve rol/aktiflik yönetimi, fiyat/depozito, kampanya, şube ekleme/düzenleme, rezervasyonlar ve filtreli CSV raporu.
- Dashboard gelir trendi, aylık gelir, araç-gün doluluk oranı ve açık hasar göstergeleri.
- İade sırasında şarj/gecikme/hasar tutarlarının depozitoyla mahsuplaşması; hasar maliyeti girilene kadar depozitonun bekletilmesi.
- 30 dakika işlem yapılmadığında istemci oturumu kapatma.
- `database/backup.ps1`: Windows Görev Zamanlayıcı ile günlük yedek alıp son 7 yedeği tutmak için örnek betik.

## Bilinen kapsam sınırları
- SRS'deki gerçek e-posta bağlantısıyla şifre sıfırlama için SMTP/e-posta sağlayıcısı ve gönderim bilgileri gerekir; bu pakette e-posta servisi yapılandırılmadığından bu akış tamamlanmış değildir.
- Ödeme gerçek banka/kart entegrasyonu değildir; SRS kapsamına uygun simülasyondur ve kart bilgisi saklanmaz.
- Otomatik oturum kapatma istemci tarafında uygulanır; üretim ortamında ayrıca sunucu tarafı oturum yenileme/iptal altyapısı kurulmalıdır.
- Bu paket statik kod kontrollerinden geçirilmiştir; veritabanı bağlantısı gerektiren uçtan uca testler kullanıcının yerel PostgreSQL ortamında yapılmalıdır.
