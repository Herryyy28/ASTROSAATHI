// Real Firebase configuration for AstroSaathi (project: astrosaathi-5eeba).
// Enables Firebase Auth on BOTH Android and Web (Chrome/Edge) automatically.
import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      default:
        throw UnsupportedError(
          'Firebase Auth is configured for Android and Web. Run on an Android device/emulator or Chrome.',
        );
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyA9z3QIjxHsk4OxItJnSHhbXGl6CqfHNE8',
    appId: '1:328322974994:web:59280f56b6fbc4396b9fcb',
    messagingSenderId: '328322974994',
    projectId: 'astrosaathi-5eeba',
    authDomain: 'astrosaathi-5eeba.firebaseapp.com',
    storageBucket: 'astrosaathi-5eeba.firebasestorage.app',
    measurementId: 'G-VPV0907H0Y',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyCgNQvnpMoYJYngDTmIqC8DVFo5gj0gYCg',
    appId: '1:328322974994:android:8bff4e4fcc4849b86b9fcb',
    messagingSenderId: '328322974994',
    projectId: 'astrosaathi-5eeba',
    storageBucket: 'astrosaathi-5eeba.firebasestorage.app',
  );
}
