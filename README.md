# Dikiş Defteri

Terzi işleri için sade bir sipariş defteri. Kimden ne alındı, fiyatı ne, parası alındı mı?
Ödeme işaretlenince sipariş arşive düşer. Telefona kurulabilen (PWA), internetsiz de açılan
bir web uygulaması: **saf HTML, CSS ve JavaScript** — derleme adımı yok.

## Neler var?

- Sipariş ekle, düzenle, sil (silme geri alınabilir)
- Durumlar: Bekliyor → Dikiliyor → Teslim edildi
- "Ödendi" işareti: ödenen sipariş arşive geçer, aylık toplamla gruplanır
- Teslim edildi ama ödenmedi: açık listede "ödeme bekliyor" olarak kalır
- Teslim tarihi: geciken işler listenin başında kırmızı görünür
- Arama ve filtreler
- Rapor: bu ay tahsil edilen, tahsil edilmeyen, sipariş sayısı, son 6 ay grafiği
- İki telefon senkronu (Firebase, isteğe bağlı)
- Yedek indir / yedekten yükle (JSON)
- Büyük butonlar, büyük yazılar, çevrimdışı çalışma, ana ekrana ekleme

## Dosyalar

```
index.html            uygulama kabuğu
app.webmanifest       PWA tanımı
sw.js                 service worker (çevrimdışı önbellek)
css/app.css           tüm stiller
js/app.js             ekranlar ve olaylar
js/store.js           siparişlerin yerel kaydı (localStorage)
js/cloud.js           Firebase giriş + Firestore eşitleme
js/format.js          Türkçe para/tarih biçimleri
js/firebase-config.js Firebase ayarları (burayı doldurursun)
firestore.rules       güvenlik kuralları
assets/               uygulama simgeleri
```

## Bilgisayarda çalıştırma

Tarayıcı `file://` ile ES modüllerini yüklemez, küçük bir sunucu gerekir. Node gerekmez:

```bash
python -m http.server 5173 --bind 127.0.0.1
```

Sonra tarayıcıda `http://127.0.0.1:5173` adresini aç.

## İki telefonun aynı veriyi görmesi (Firebase)

Tek seferlik kurulum, yaklaşık 10 dakika:

1. [console.firebase.google.com](https://console.firebase.google.com) → **Proje ekle** (ör. `dikis-defteri`).
2. **Build → Authentication → Get started → Email/Password** sağlayıcısını etkinleştir.
3. **Build → Firestore Database → Create database** (bölge: `eur3` veya sana yakın olan).
   **Rules** sekmesine bu repodaki `firestore.rules` içeriğini yapıştır ve yayınla.
4. **Proje ayarları → Uygulamalar → Web (`</>`)** ile bir web uygulaması ekle.
   Verilen `firebaseConfig` değerlerini `js/firebase-config.js` dosyasına yapıştır (tırnakların içine).
5. Uygulamayı telefonda aç → **Ayarlar → İki telefon senkronu → İlk kurulum: yeni defter oluştur**.
   Bir e-posta ve şifre belirle. İkinci telefonda aynı e-posta/şifreyle **Giriş yap**.

Notlar:

- Firebase web ayarları (apiKey vb.) gizli bilgi değildir; veriyi koruyan şey `firestore.rules`
  dosyasındaki kurallardır. Bu yüzden repoya eklenebilir.
- Bu ayarlar boş bırakılırsa uygulama yalnızca o telefonda çalışır, sorun çıkmaz.
- Firebase'in ücretsiz planı bu kullanım için fazlasıyla yeterlidir.
- Giriş yapılmadan girilen siparişler, giriş yapıldığında buluta taşınır.

## GitHub Pages'e yayınlama

1. Repoyu GitHub'a yükle (`main` dalı).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. `.github/workflows/pages.yml` her `main` push'unda siteyi yayınlar.
4. Telefonda yayın adresini Chrome'da aç → menü → **Ana ekrana ekle**.

Başka bir hesapta/repoda yayınlarken `js/firebase-config.js` senin projenin ayarlarıyla dolu olmalı.

## Telefona kurma

- **Android (Chrome):** siteyi aç → sağ üst menü → **Ana ekrana ekle** → **Yükle**.
- **iPhone (Safari):** paylaş → **Ana Ekrana Ekle**.

Kurulduktan sonra tam ekran açılır ve internet olmadan da çalışır (veriler telefondadır).

## Lisans

MIT — bkz. [LICENSE](LICENSE).
