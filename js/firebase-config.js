/**
 * İki telefonun aynı veriyi görmesi için Firebase ayarları.
 *
 * Firebase Console → Proje ayarları → "Uygulamalar" → Web uygulaması
 * bölümündeki değerler. Adım adım anlatım README.md içinde.
 *
 * Boş bırakılırsa uygulama yalnızca bu telefonda çalışır (yerel kayıt).
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyCV6JvsTrnLw0Bc950Q4sQ9bEfYrG_B8o8',
  authDomain: 'yks-tercih-takip.firebaseapp.com',
  projectId: 'yks-tercih-takip',
  storageBucket: 'yks-tercih-takip.firebasestorage.app',
  messagingSenderId: '142057352119',
  appId: '1:142057352119:web:f9a419cfc9a409b56d5632',
}

export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (value) => typeof value === 'string' && value.length > 0 && !value.startsWith('BURAYA'),
)
