import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js'
import { getOrders, mergeRemote } from './store.js'

const SDK_VERSION = '13.4.0'
const SDK_BASE = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`

async function loadSdk() {
  const [appModule, authModule, firestoreModule] = await Promise.all([
    import(`${SDK_BASE}/firebase-app.js`),
    import(`${SDK_BASE}/firebase-auth.js`),
    import(`${SDK_BASE}/firebase-firestore.js`),
  ])
  return { appModule, authModule, firestoreModule }
}

export const cloud = {
  configured: isFirebaseConfigured,
  user: null,
  status: isFirebaseConfigured ? 'idle' : 'off',
  message: '',
  handlers: {},
  _sdk: null,
  _api: null,
  _uid: null,
  _unsubscribe: null,
  _starting: null,

  async start(handlers = {}) {
    this.handlers = handlers
    if (!this.configured) {
      this.status = 'off'
      return false
    }
    if (this._starting) return this._starting

    this._starting = (async () => {
      try {
        const sdk = await loadSdk()
        const app = sdk.appModule.initializeApp(firebaseConfig)
        const auth = sdk.authModule.getAuth(app)
        const db = sdk.firestoreModule.getFirestore(app)
        this._sdk = sdk
        this._api = { auth, db }
        this.status = 'ready'

        sdk.authModule.onAuthStateChanged(auth, (user) => {
          this.user = user
          this._uid = user ? user.uid : null
          if (user) this._attach()
          else this._detach()
          this.handlers.onUser?.(user)
        })
        return true
      } catch (error) {
        console.warn('Firebase yüklenemedi', error)
        this.status = 'error'
        this.message = 'Buluta bağlanılamadı. Uygulama bu telefonda çalışmaya devam ediyor.'
        this.handlers.onStatus?.(this)
        return false
      } finally {
        this._starting = null
      }
    })()

    return this._starting
  },

  _attach() {
    this._detach()
    if (!this._sdk || !this._api) return
    const { firestoreModule: fs } = this._sdk
    const collectionRef = fs.collection(this._api.db, 'users', this._uid, 'orders')

    this._unsubscribe = fs.onSnapshot(
      collectionRef,
      (snapshot) => {
        const remote = snapshot.docs.map((doc) => doc.data())
        mergeRemote(remote)
        this.status = 'synced'
        this.message = ''
        this.handlers.onStatus?.(this)
        void this._pushOutdated(remote)
      },
      (error) => {
        console.warn('Bulut verisi okunamadı', error)
        this.status = 'error'
        this.message = 'Veri eşitlenemedi. İnternet bağlantısını kontrol et.'
        this.handlers.onStatus?.(this)
      },
    )
  },

  _detach() {
    if (this._unsubscribe) {
      this._unsubscribe()
      this._unsubscribe = null
    }
  },

  async _pushOutdated(remoteOrders) {
    if (!this._api || !this._uid) return
    const remoteById = new Map(remoteOrders.map((order) => [order.id, order]))
    for (const order of getOrders()) {
      const remote = remoteById.get(order.id)
      if (!remote || order.updatedAt > remote.updatedAt) {
        try {
          await this.push(order)
        } catch (error) {
          console.warn('Sipariş buluta yazılamadı', error)
        }
      }
    }
  },

  async signIn(email, password) {
    const sdk = this._sdk
    if (!sdk || !this._api) throw new Error('Bulut hazır değil')
    await sdk.authModule.signInWithEmailAndPassword(this._api.auth, email.trim(), password)
  },

  async signUp(email, password) {
    const sdk = this._sdk
    if (!sdk || !this._api) throw new Error('Bulut hazır değil')
    await sdk.authModule.createUserWithEmailAndPassword(this._api.auth, email.trim(), password)
  },

  async signOut() {
    const sdk = this._sdk
    if (!sdk || !this._api) return
    await sdk.authModule.signOut(this._api.auth)
  },

  async push(order) {
    if (!this._api || !this._uid || !this._sdk) return false
    const { firestoreModule: fs } = this._sdk
    const ref = fs.doc(this._api.db, 'users', this._uid, 'orders', order.id)
    await fs.setDoc(ref, order)
    return true
  },
}

export function authErrorMessage(error) {
  const code = error?.code ?? ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-posta veya şifre hatalı.'
    case 'auth/invalid-email':
      return 'E-posta adresi geçersiz görünüyor.'
    case 'auth/email-already-in-use':
      return 'Bu e-posta zaten kayıtlı. "Giriş yap" seçeneğini dene.'
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalı.'
    case 'auth/network-request-failed':
      return 'İnternete bağlanılamadı.'
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı, biraz sonra tekrar dene.'
    case 'auth/configuration-not-found':
    case 'auth/operation-not-allowed':
      return 'Firebase projesinde E-posta/Şifre girişi açık değil. Console → Authentication → Sign-in method → Email/Password → Enable.'
    default:
      return 'İşlem tamamlanamadı. Bilgileri kontrol edip tekrar dene.'
  }
}
