/**
 * İki telefonun aynı veriyi görmesi için Firebase ayarları.
 *
 * Firebase Console → Proje ayarları → "Uygulamalar" → Web uygulaması
 * bölümündeki değerleri buraya yapıştır. Adım adım anlatım README.md içinde.
 *
 * Boş bırakılırsa uygulama yalnızca bu telefonda çalışır (yerel kayıt).
 */
export const firebaseConfig = {
  apiKey: 'BURAYA_API_KEY',
  authDomain: 'BURAYA.firebaseapp.com',
  projectId: 'BURAYA',
  storageBucket: 'BURAYA.appspot.com',
  messagingSenderId: 'BURAYA',
  appId: 'BURAYA',
}

export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === 'string' && value.length > 0 && !value.startsWith('BURAYA'),
)
