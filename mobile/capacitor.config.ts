import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Applications natives Vokso (Android, iOS : iPhone, iPad et Mac Apple
 * Silicon). L'interface est embarquée dans l'app (www/, construit depuis src/
 * par `npm run build`) ; seules les données viennent de https://vokso.fr/api.
 * Une évolution de l'interface demande donc une nouvelle version sur les
 * stores, contrairement au contenu (épisodes), toujours à jour.
 */
const config: CapacitorConfig = {
  appId: 'fr.vokso.app',
  appName: 'Vokso',
  webDir: 'www',
  backgroundColor: '#f3eee4',
  android: {
    // Pas de contenu http:// mêlé aux pages de l'app.
    allowMixedContent: false,
  },
  ios: {
    // Les zones sûres (encoche, barre d'accueil) sont gérées en CSS.
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#f5c400',
      showSpinner: false,
    },
  },
};

export default config;
