# Publier Vokso sur l'App Store et le Play Store

Les apps sont prêtes à être signées (`mobile/`). Ce document liste ce qu'il
reste à faire le jour de la publication, et les textes à copier dans les fiches.

## 1. État au 30/11/2026

| Point | État |
|---|---|
| Build iOS (simulateur, et version de publication sans signature) | Vérifié |
| Parcours iOS simulateur iPhone : accueil, fiche, lecture, arrière-plan, téléchargement | Vérifié |
| Accueil sur simulateur iPad | Vérifié |
| Build Android (APK debug, et AAB de publication sans signature) | Vérifié |
| Dictée au micro : démarrage, arrêt, suppression, envoi | Vérifié dans un navigateur avec un micro et un serveur simulés ; **format audio réel d'un iPhone non testé** |
| Android sur émulateur : accueil, lecture écran éteint, commandes pause / lecture / avance, téléchargement, lecture en mode avion, partage, feuille de signalement | Vérifié |
| Android sur un vrai téléphone | **Non testé** |
| Envoi réel d'un signalement depuis l'app | **Non testé** (envoie un mail ; la route de l'API est couverte par ses tests) |
| Écran verrouillé (commandes, pochette) sur un vrai iPhone / Android | **Non testé** |
| Création d'un épisode de bout en bout depuis l'app | **Non testée** (pour ne pas consommer de crédit IA ; le suivi a été testé avec des réponses simulées) |

À faire sur un vrai téléphone avant d'envoyer : créer un épisode (texte puis
micro), verrouiller l'écran pendant la lecture, passer en mode avion et lire un
épisode téléchargé.

## 2. Comptes à ouvrir (payants)

- Apple Developer Program : 99 $ / an.
- Google Play Console : 25 $ une fois. Un compte personnel récent doit faire
  tester l'app par 12 personnes pendant 14 jours avant la mise en production.

## 3. iOS

1. `cd mobile && npm run ios:open`.
2. Dans Xcode, cible « App » → Signing & Capabilities → choisir l'équipe.
3. Product → Archive → Distribute App → App Store Connect.
4. Dans App Store Connect : fiche ci-dessous, captures, confidentialité, envoi en revue.

Déjà en place dans le projet : description de l'usage du micro, mode
d'arrière-plan audio, déclaration « pas de chiffrement soumis à export »,
manifeste de confidentialité (`PrivacyInfo.xcprivacy`), français par défaut.

Liens d'épisode ouverts dans l'app (facultatif) : ajouter la capacité
« Associated Domains » (`applinks:vokso.fr`) et publier
`https://vokso.fr/.well-known/apple-app-site-association` avec l'identifiant
d'équipe.

## 4. Android

1. Créer la clé de signature **une seule fois**, et la sauvegarder hors du dépôt
   (la perdre empêche toute mise à jour) :
   `keytool -genkeypair -v -keystore vokso.jks -alias vokso -keyalg RSA -keysize 2048 -validity 10000`
2. Construire : `VOKSO_KEYSTORE=/chemin/vokso.jks VOKSO_KEYSTORE_PASSWORD=… VOKSO_KEY_ALIAS=vokso npm run android:apk`
3. Envoyer `exports/android/vokso-1.0.aab` dans la Play Console.

Formulaires de la Play Console :

- **Service de premier plan** : type « Lecture multimédia » (l'audio continue
  écran éteint, avec une notification de lecture).
- **Autorisation micro** : dictée du sujet d'un épisode, à la demande de l'utilisateur.
- **Contenu généré par IA** : oui ; un bouton « Signaler cet épisode » existe sur chaque fiche.

Liens d'épisode ouverts dans l'app (facultatif) : publier
`https://vokso.fr/.well-known/assetlinks.json` avec l'empreinte SHA-256 de la
clé de signature Play (Play Console → Intégrité de l'app).

## 5. Confidentialité (mêmes réponses sur les deux stores)

L'app n'a ni compte, ni publicité, ni pistage, ni SDK tiers.

| Donnée | Collectée | Liée à la personne | Usage |
|---|---|---|---|
| Message vocal (dictée du sujet) | Oui, si l'utilisateur dicte | Non | Fonctionnement de l'app |
| Sujet écrit de l'épisode | Oui | Non | Fonctionnement de l'app |
| Écoutes et téléchargements (comptage) | Oui | Non | Statistiques |
| Tout le reste (contacts, position, identifiants…) | Non | — | — |

- Suivi publicitaire : non. Données chiffrées en transit : oui (HTTPS).
- Suppression : rien n'est rattaché à une personne ; l'app propose « Effacer
  mes données sur cet appareil ».
- Politique de confidentialité : https://vokso.fr/app/politique-de-confidentialite
  (à compléter d'un paragraphe sur les apps avant publication).
- Contact / assistance : https://vokso.fr/app/contact

## 6. Fiche

- **Nom** : Vokso
- **Sous-titre (30 car.)** : Un sujet, un podcast par IA
- **Catégorie** : Éducation (secondaire : Divertissement)
- **Âge** : 12+ / « Tous publics avec contenu généré par les utilisateurs » (contenu créé par IA à partir de sujets libres, modéré)
- **Mots-clés** : podcast, IA, audio, apprendre, culture, sciences, histoire, voix, écouter, créer

**Description courte (80 car.)** : Donnez un sujet en une phrase : Vokso en fait un podcast à écouter.

**Description** :

> Un sujet en une phrase. Un podcast.
>
> Écrivez un thème ou dictez-le au micro : Vokso se documente, écrit le texte,
> dessine la pochette et enregistre la voix. Quelques minutes plus tard,
> l'épisode est prêt.
>
> • Créez vos épisodes : de 1 à 15 minutes, du survol au niveau expert.
> • Écoutez la sélection du jour et toute la discothèque, classée par thèmes.
> • Téléchargez pour écouter sans réseau, reprenez là où vous vous étiez arrêté.
> • Lisez le texte de chaque épisode et partagez-le en un geste.
>
> Gratuit, sans inscription et sans publicité, avec un nombre de créations
> limité par jour. Les épisodes sont générés par intelligence artificielle
> (Mistral AI) sur une infrastructure européenne et peuvent contenir des
> erreurs ; chaque épisode créé rejoint la discothèque publique.

**Notes pour la revue Apple** : aucune connexion requise. Les contenus sont
générés par IA à partir d'un sujet libre, filtrés avant publication (sujet et
texte modérés) ; chaque fiche a un bouton « Signaler cet épisode », traité par
l'équipe (contact@vokso.fr).

## 7. Captures d'écran

À prendre dans le simulateur (`npm run ios:sim`, puis Cmd+S) : accueil, Créer,
suivi d'une création, fiche épisode, lecteur, bibliothèque. Tailles demandées :
iPhone 6,9", iPad 13", et téléphone Android.
