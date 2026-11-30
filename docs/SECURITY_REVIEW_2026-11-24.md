# Revue de sécurité avant publication commerciale — 24 novembre 2026

Base vérifiée : `main` à `481078407c48e5e8af65c2e154512172b69ae916`.
Cette PR prépare des protections ; elle ne constitue pas une autorisation de publier.

## Modifications proposées

- Le pont d'export Android vérifie l'espace disponible dans le cache privé avant
  le transfert et pendant chaque bloc. Il conserve une réserve pour le système,
  abandonne un transfert inactif après 60 secondes et un transfert après 24 heures.
  Il nettoie les fichiers temporaires à l'annulation, à l'erreur et après copie,
  ainsi que les fichiers abandonnés de plus de 24 heures au démarrage. Le délai
  ne s'applique pas pendant le choix de la destination Android.
- La WebView n'autorise plus les domaines de polices inutilisés et limite les
  chemins jsDelivr aux trois dépendances figées utilisées par les voix. Les
  modèles Hugging Face restent distants ; leurs redirections et le chargement
  dynamique doivent être contrôlés sur appareil réel avant publication.
  Le build Android applique une CSP dédiée qui retire les origines Firebase et
  Google et interdit les images et cadres distants. Le rendu de l'export MP3
  utilise un cadre isolé de la même origine, couvert par un test CSP dédié.
- La signature Android échoue si un seul des deux fichiers de signature est
  présent. La création d'une nouvelle identité exige `-CreateSigningKey`.
  La clé et son mot de passe protégé restent exclus de Git.
- Les actions GitHub des workflows existants sont figées sur des SHA vérifiés.
  Un workflow distinct analyse le code avec CodeQL, l'historique avec Gitleaks
  et les dépendances verrouillées avec `pnpm audit`, y compris ONNX Runtime Web.

## Constatations conservées et limites

- L'import JSON actif refuse les fichiers de plus de 5 Mo avant lecture et
  valide la structure avant insertion. Les samples audio sont limités à 30 Mo
  avant décodage. Une taille compressée ne borne pas la mémoire après décodage :
  un essai isolé avec fichier audio malformé reste nécessaire.
- Le partage public est accessible par un UUID v4 de 128 bits, dont 122 aléatoires,
  généré par `crypto.randomUUID`. Les règles refusent la liste anonyme et les écritures
  d'autres comptes. Un lien connu donne accès à son contenu jusqu'à révocation.
- Les règles Firestore refusent la suppression physique des sauvegardes, de leur
  historique et des partages. Un mécanisme d'effacement complet côté serveur,
  avec vérification d'identité et nettoyage des sous-collections, est nécessaire
  avant de promettre la suppression définitive des données ou du compte.
- L'API d'administration confirme App Check `ENFORCED` pour Firestore et
  `UNENFORCED` pour Authentication. Les règles Firestore déployées correspondent
  au dépôt. La lecture des extensions renvoie 403 ; la présence d'une extension
  d'effacement n'a pas pu être vérifiée. Aucun réglage ni compte n'a été modifié.
- Les dépendances exécutables du moteur neuronal et les modules Firebase web
  restent chargés à distance. Les fichiers du modèle Piper et de la voix Kokoro
  sont vérifiés par SHA-256 contre les objets Git LFS des révisions épinglées.
  Les modules exécutables n'ont pas de contrôle cryptographique à l'import.
  Embarquer eSpeak demanderait de traiter la redistribution sous GPL-3.0.
- Aucun secret administratif ni clé de signature n'apparaît dans les noms de
  fichiers suivis ou ajoutés dans l'historique inspecté. Cela ne remplace pas une
  analyse de contenu Gitleaks complète, qui est ajoutée en CI.

## Publication Google Play : contrôle séparé

- Le build APK conserve l'API 35 par défaut. Google Play exige
  l'API 36 pour une nouvelle application et les mises à jour depuis le
  31 août 2026, ainsi qu'un AAB pour une nouvelle application. La cible API 36
  a été vérifiée dans un APK et dans un AAB de test. Le script de bundle vérifie
  le DEX et tous les actifs. L'installation via Play App Signing reste à tester.
- Confirmer dans Play Console l'identité de signature et la clé d'envoi, la
  déclaration Data safety, la politique de confidentialité, la fiche de
  suppression de données et les exigences de test du compte développeur.
- Le coffre de signature local doit être sauvegardé séparément, chiffré et avec
  contrôle d'accès. Ne jamais copier les fichiers de signature dans une PR ni
  dans un paquet de récupération de code.

Sources officielles :

- https://support.google.com/googleplay/android-developer/answer/11926878
- https://developer.android.com/guide/app-bundle
- https://support.google.com/googleplay/android-developer/answer/9842756
- https://support.google.com/googleplay/android-developer/answer/10144311
- https://firebase.google.com/docs/app-check/enable-enforcement

## Vérifications réalisées

- Compilation de `MainActivity.java` contre `android-35/android.jar` : réussite.
- `android/test-apk-assets.ps1` : réussite.
- Vérification de syntaxe des scripts du pont Android et du build de production :
  réussite.
- L'installation verrouillée a réussi avec le magasin de certificats Windows.
  Les vérifications locales de robustesse et de rendu du texte importé ont réussi.
  Le test manuel du sélecteur MP3 Windows n'a pas trouvé le fichier attendu.
- Sur le premier commit de la PR, les suites production, compatibilité des
  navigateurs, Firebase isolé, compatibilité neuronale et suite complète ont
  réussi. CodeQL, Gitleaks et l'empaquetage Android ont réussi. Android 15 et 16
  ont échoué sur le même test de navigation portrait, avec un onglet Multipiste
  inaccessible au toucher du banc de test. Le job Android 14 a été annulé.
- L'audit npm du premier commit a signalé deux alertes élevées. Les versions
  verrouillées de `@grpc/grpc-js` et `body-parser` ont été corrigées. Le nouvel
  audit au seuil élevé passe et compte quatre alertes modérées restantes.
- Les six alertes élevées Dependabot de `main` ont été rapprochées des fichiers
  audités. La racine utilise les versions corrigées de gRPC et Undici. Cinq
  alertes provenaient d'un second verrou Firebase non utilisé par la CI. Le
  verrou secondaire a été retiré, et la suite Firebase conserve le verrou
  principal. Les alertes de `main` refléteront ce changement après fusion.
- MobSF et le comportement Android sur téléphone physique restent à vérifier.
- Les tests navigateur et CPU de synthèse ont réussi avec les empreintes des
  actifs vocaux. Le banc Android fait défiler le rail avec un geste natif avant
  de toucher l'onglet hors écran. Il exige toujours le changement de mode.

## Contrôle de l'effacement avant ouverture commerciale

Utiliser un compte de test dédié avec une sauvegarde, son historique et au moins
un lien public. Vérifier un parcours accessible depuis le site et depuis
l'application Play, et vérifier l'identité du demandeur avant toute suppression.
Tester côté serveur l'effacement récursif de `users/{uid}` et la suppression
des documents `playlistShares` dont `ownerUid` correspond. Les partages utilisent
des identifiants aléatoires et nécessitent cette recherche explicite.
Contrôler que les liens connus sont refusés, que le compte Auth est supprimé et
que les données d'un deuxième compte sont intactes. Le refus des suppressions
physiques depuis le client Firestore doit rester en place.

Avant fusion, examiner les résultats de la CI de cette PR, le statut CodeQL
par défaut du dépôt pour éviter une analyse doublonnée, et exécuter les essais
Android d'export long, manque d'espace, interruption et voix neuronales.
