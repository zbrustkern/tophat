import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getAuth, Auth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, Firestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, FirebaseStorage } from "firebase/storage";
import { getFirebaseConfig } from "./config";

let firebaseApp: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

if (typeof window !== "undefined") {
  try {
    const config = getFirebaseConfig();
    // Check if all required fields have values
    if (config.apiKey && config.authDomain && config.projectId) {
      if (!getApps().length) {
        firebaseApp = initializeApp(config);
        auth = getAuth(firebaseApp);
        db = getFirestore(firebaseApp);
        storage = getStorage(firebaseApp);
        if (process.env.NODE_ENV === 'development' && config.projectId === 'demo-tophat-local' &&
            ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
          connectAuthEmulator(auth, 'http://127.0.0.1:19099', { disableWarnings: true });
          connectFirestoreEmulator(db, '127.0.0.1', 18080);
        }
      } else {
        firebaseApp = getApps()[0];
        auth = getAuth(firebaseApp);
        db = getFirestore(firebaseApp);
        storage = getStorage(firebaseApp);
      }
    } else {
      console.warn('Incomplete Firebase configuration');
    }
  } catch (error) {
    console.error('Error initializing Firebase:', error);
  }
}

export { firebaseApp, auth, db, storage };