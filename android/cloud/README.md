# Compilation SDK Android isolée (Firebase natif)

Ce projet Gradle partage le lanceur Java et les ressources validées de
`android/app`. Il ne remplace ni `android/build-apk.ps1`, ni la matrice
`android/qa/build.py`, ni le site public. Les classes Firebase sont propres à
ce projet. Le manifeste généré conserve l'identité, les propriétés de sécurité
et le point d'entrée historique, avec `CloudApplication` et le lanceur
`CloudMainActivity` réservés au projet SDK. Le lanceur local conserve ses
comportements et son canal d'export ; les hooks ajoutés sont vides en mode local.

## Préparer une compilation locale

- Installer JDK 17+, Gradle 8.13 (archive binaire officielle SHA-256
  `20f1b1176237254a6fc204d8434196fa11a4cfb387567519c61556e8710aed78`),
  Android SDK API 36 et Build Tools 35.0.0, Python 3, Node, PowerShell 7.
- Installer les dépendances web verrouillées (`pnpm install --frozen-lockfile`
  à la racine du dépôt). Utiliser un espace de compilation indépendant lorsque
  la préparation web native ou web publique utilise `dist/site` simultanément.
- Placer le vrai fichier téléchargé dans `android/cloud/google-services.json`
  (ignoré de Git), jamais dans les ressources web ou dans une variante `src/`.
  Le préflight existant vérifie son identité et ses clients OAuth à chaque build.
- Exécuter depuis la racine :

```sh
gradle -p android/cloud -PrenaxPython=python3 assembleRelease
```

Sur Windows, utiliser `-PrenaxPython=python` si nécessaire. Pour la cible API 36,
ajouter `-PrenaxTargetSdk=36` (API 35 par défaut, minimum 26).

Le résultat est **non signé** : `android/cloud/build/outputs/apk/release/`.
Aucun APK de signature debug n'est produit. Ne pas distribuer ce résultat sans
vérifier le manifeste fusionné (permissions, exports, sauvegardes, cleartext,
debug), les ressources et l'alignement, puis le signer avec l'identité RENAX
existante et vérifier les empreintes exactes. Ne jamais générer une nouvelle
identité pour contourner l'absence de la clé privée.

Sur le PC Windows propriétaire, voir [le parcours du candidat signé](SIGNED-CANDIDATE-LOCAL.md). Le script est préparé mais son exécution réelle sur ce poste reste à vérifier.

La compilation ne prouve pas l'authentification, la synchronisation, App Check,
la persistance des données ni l'absence de régression. Le WebView garde son SDK
Firebase web désactivé et reçoit un canal natif séparé, lié au document HTTPS
local et à un nonce. Aucun jeton ni justificatif OAuth n'est transmis par ce
canal. Les trames sont bornées et les réponses de session obsolètes rejetées.
Le mode local reste disponible tant qu'aucune session native n'est établie.
Le partage natif réutilise le format web et les quatre opérations Firestore
bornées, sous le même verrou que l'authentification et la synchronisation.
Le dialogue Track existant permet publication, révocation, réception par
collage d'un lien public RENAX et actualisation explicite, y compris d'une
playlist reçue en lecture seule. Les actualisations Android sont **manuelles**
pour limiter les lectures et écritures Spark ; les abonnements web existants
ne sont pas modifiés. L'ouverture automatique d'un lien dans l'APK (Android App
Links) n'est pas implémentée. Un jeton conservé localement avant création
permet de réconcilier un accusé perdu ; une création simultanée sur deux
appareils ne dispose pas d'une contrainte serveur d'unicité par playlist.
Ces parcours restent à valider avec le Firebase réel et l'APK signée.

La sauvegarde Android effectue une lecture complète avant la première écriture
et après un changement de session, une actualisation explicite ou une lecture
périodique arrivée à échéance (cinq minutes). Les modifications locales entre
ces lectures passent directement par les transactions à contrôle de révision :
aucune relecture intégrale par édition. Un conflit entraîne toujours la fusion
avec le document distant et une nouvelle tentative sur sa révision ; une lecture
complète interrompue interdit les écritures jusqu'à sa réussite. La récupération
invitée différée reste soumise à une lecture complète. Ces limites ne garantissent
pas que tous les utilisateurs restent dans les quotas Spark du projet : les
lectures périodiques, les transactions et l'historique comptent aussi.
[Quotas officiels Firestore](https://firebase.google.com/docs/firestore/pricing).

La suppression automatique du compte reste désactivée : le mécanisme prévu
dans SECURITY.md exige un effacement récursif côté serveur (extension Blaze)
avant activation. Aucun changement aux règles Firebase, projet, facturation
ou base de données n'est effectué.

## Contrôles automatisés

```sh
python -m unittest discover -s android/cloud -p test_prepare_cloud.py
```

La CI dédiée `android-cloud-compile.yml` compile les classes et exécute le
contrôle Lint de la release avec une configuration synthétique volontairement
inutilisable qui est détruite à la fin (et jamais téléchargée ni installée).
Les ressources Google générées sont nécessaires pour la compilation ; l'option
`renaxCiCompileOnly` limite les tâches à `compileReleaseJavaWithJavac`, seul ou
suivi de `lintVitalRelease`. Aucun APK ni bundle n'est permis, et une
compilation de livraison refuse ce fixture.
Aucune preuve de connexion réelle ou de signature n'en découle.

Sources officielles des versions épinglées :
[AGP 8.13](https://developer.android.com/build/releases/agp-8-13-0-release-notes),
[Gradle](https://gradle.org/release-checksums/),
[Firebase Android](https://firebase.google.com/support/release-notes/android),
[Credential Manager](https://developer.android.com/jetpack/androidx/releases/credentials),
[Google ID](https://developers.google.com/identity/android-credential-manager/releases).
