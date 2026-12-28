# Candidat Android signé — poste Windows propriétaire

Ce parcours produit **un candidat privé, jamais une livraison**. La signature, l'audit statique, puis les essais réels doivent être effectués sur le SHA Git exact approuvé. Le script ne fusionne aucune PR, ne publie rien, ne touche ni à Firebase ni aux données utilisateur, ne crée aucune clé et n'active pas de facturation.

## Préparation locale

- Sur le PC Windows et sous le compte qui a créé `password.dpapi`, utiliser PowerShell 7, JDK 17+ (`JAVA_HOME`), Python 3, Node et pnpm installés. SDK Android 36 et Build Tools 35.0.0, Gradle 8.13 extrait depuis l'archive officielle vérifiée (SHA-256 : `20f1b1176237254a6fc204d8434196fa11a4cfb387567519c61556e8710aed78`).
- Checkout propre du SHA autorisé après CI, idéalement dans un espace dédié. Le SHA est fourni au script et revérifié après compilation. `pnpm install --frozen-lockfile` avant le script. Le répertoire `android/cloud/build` doit être absent : le script ne supprime pas de build antérieur.
- Placer le **vrai** `google-services.json` fourni à RENAX dans `android/cloud/google-services.json` (local, ignoré par Git). Jamais dans une variante `src/`, un commit, un journal ou un artefact partagé.
- Conserver la paire originale `renax-drums.jks` et `password.dpapi`, alias `renaxdrums`, dans le répertoire de signature local existant. Par défaut `android/signing` ; avec `-SigningDirectory`, indiquer son chemin d'origine sans copier la clé dans le nouveau checkout. Le déchiffrement DPAPI exige le compte Windows propriétaire. Le script refuse les empreintes différentes ; jamais utiliser `-CreateSigningKey`.
- Choisir une **nouvelle** sortie privée locale hors checkout et hors dossier de signature, dont le parent existe. Éviter les dossiers synchronisés avec un service cloud. Ne pas activer les build scans ni les journaux détaillés Gradle ; utiliser uniquement une installation Gradle et des caches locaux de confiance.

Exemple (remplacer les chemins et le SHA par les valeurs vérifiées du candidat) :

```powershell
pwsh -NoProfile -File .\android\cloud\build-signed-candidate.ps1 `
  -SourceSha '<SHA Git approuvé, 40 caractères hexadécimaux>' `
  -AndroidSdkRoot 'C:\Android\Sdk' `
  -Gradle 'C:\Gradle\gradle-8.13\bin\gradle.bat' `
  -SigningDirectory 'C:\RENAX-original\android\signing' `
  -OutputDirectory 'C:\RENAX-prive\candidat-001'
```

La cible est 35 par défaut (option `-TargetSdk 36` distincte). La construction Gradle reste non signée jusqu'à la vérification des deux empreintes du certificat public original. Le mot de passe n'est mis dans une variable d'environnement éphémère que pendant `keytool` et `apksigner`, après Gradle ; jamais en argument littéral. Le script nettoie cette variable même si une étape échoue.

## Résultat et barrières

- `candidate-status.json` : SHA source, empreintes publiques, état du candidat. `release_ready` demeure toujours `false`.
- `cloud-manifest-review.json` : manifeste XML réellement préparé pour le packaging Gradle **et provenance directe des dépendances**, contrôlés avant signature. Le profil de candidat privé tolère exclusivement les trois permissions SDK observées en CI sur `a33ab9d3` : `USE_BIOMETRIC` / `USE_FINGERPRINT` (AndroidX Biometric 1.1.0, permissions normales de compatibilité du gestionnaire d'identifiants), `READ_GSERVICES` (reCAPTCHA 18.6.1, dépendance de protection de l'authentification). Les chemins et valeurs de configuration ne sont pas publiés. Les quatre composants exportés doivent correspondre à leur provenance/version et à leur forme approuvées ; le service de révocation Google et le récepteur ProfileInstaller conservent leurs permissions protectrices. Les deux activités de retour Firebase doivent encore être revues sur le candidat réel (URI exactes, échec des retours invalides, aucune fuite de session). Aucune permission micro, caméra, stockage ou localisation n'est ajoutée. Toute dérive exige une nouvelle revue ; ce contrôle permet uniquement de signer un candidat privé, pas de le distribuer. Sources : [permissions Android](https://developer.android.com/reference/android/Manifest.permission), [Firebase Auth et reCAPTCHA](https://docs.cloud.google.com/identity-platform/docs/recaptcha-enterprise).
- `candidate-NOT-RELEASE.apk` : fichier signé **privé**, dont le SHA-256 est vérifié lors de l'audit statique.
- `signed-apk-audit.json` : rapport de signature v2/v3 RENAX, identité, cible, permissions, flags et intégrité des assets/audio. L'audit strict peut refuser l'ajout de permissions ou une différence d'inventaire introduite par les SDK ; revoir la cause avant tout changement. Ne jamais ignorer un rejet ou élargir une liste sans examen.
- Un état `STATIC_PASS_NOT_RELEASE` n'autorise ni publication ni distribution. Conserver le candidat exact et son hash pour l'audit indépendant, l'examen des dépendances (arbre `releaseRuntimeClasspath`, dans un terminal sans secrets), les essais de compte Firebase/App Check, la matrice cloud complète et le Samsung S23. Les essais cloud réels sont encore à exécuter. Ne pas lancer le probe QA historique sur un téléphone personnel ou un compte réel : il est destiné à un environnement de test isolé et exige une adaptation au lanceur cloud, au contrôle d'accès et à la signature de test.

**Limites de validation :** script Windows préparé sans lecture de secret ni compilation réelle. Son exécution PowerShell/DPAPI, l'assemblage APK et la signature v2/v3 doivent être vérifiés sur le PC propriétaire avant usage. Les rapports restent privés ; seul un bilan expurgé et le hash du candidat sont à communiquer. Toute erreur maintient le candidat non délivrable.
