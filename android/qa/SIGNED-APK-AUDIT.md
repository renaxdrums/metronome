# Audit final du candidat Android connecté

**Barrière de livraison.** Le rapport statique ne remplace ni les tests sur
Android ni la revue indépendante. Le dépôt et la version Web restent gelés
hors correctifs convenus. Aucun APK connecté ne doit être distribué en se
fondant seulement sur la CI de l'ancien APK local.

## 1. Identité, chaîne de build et intégrité

- Enregistrer le SHA Git exact, le SHA-256 du fichier APK final, les versions
  du SDK, de Gradle/JDK et le graphe des dépendances résolues ; vérifier leurs
  sources, licences, vulnérabilités et changements inattendus.
- Préflight Firebase sur le JSON fourni, jamais de fichier de configuration
  individuel, clé privée, mot de passe, compte de service ou jeton dans Git,
  les artefacts de CI publics ou les journaux.
- Construire depuis une arborescence propre ; comparer les ressources préparées
  aux sources autorisées, et l'audio aux empreintes verrouillées.
- Signer avec la clé RENAX existante (pas de nouvelle clé incompatible). Ne
  jamais désinstaller l'application du téléphone pour résoudre un conflit de
  certificat ; sauvegarder les données locales avant mise à jour.
- Exécuter le contrôle statique suivant après signature, avec les outils SDK
  Android officiels, le répertoire d'assets exact du build et un rapport neuf :

```sh
python android/qa/audit_signed_apk.py \
  --apk /path/candidate.apk --prepared-assets /path/generated/assets \
  --aapt2 /path/aapt2 --apksigner /path/apksigner --zipalign /path/zipalign \
  --target-sdk 35 --manifest-report /path/cloud-manifest-review.json \
  --report /path/signed-apk-audit.json
```

Le contrôle exige notamment les signatures v2/v3, le certificat RENAX, le
package, les SDK, les restrictions de permissions, l'absence de débogage,
les interdictions de sauvegarde Android et de trafic clair, les chemins ZIP,
l'inventaire et les empreintes des assets, l'audio verrouillé. L'inventaire des permissions signées doit correspondre exactement au rapport
du manifeste préparé et à la provenance SDK revue du candidat privé. Toute
dérive de permission, composant ou ressource déclenche une nouvelle revue ;
ne pas élargir automatiquement les listes pour faire passer le test. Le résultat conserve
`release_ready: false`, y compris si le contrôle statique réussit.

## 2. Sécurité du candidat connecté

- Inspecter le manifeste **fusionné**, composants exportés et intent filters ;
  confirmer que le pont natif n'est joignable que depuis le document HTTPS
  embarqué approuvé, origine/port, tailles, types, séquences et réponses bornés.
- Attestation App Check Play Integrity configurée pour le canal réel, pas de
  fournisseur debug ni de contournement de l'enforcement. Vérifier la connexion
  avec un compte autorisé ainsi que le rejet sans attestation valide. Si la
  distribution hors Play est prévue, vérifier les paramètres et le verdict sur
  un vrai appareil avant d'activer l'enforcement ; aucune modification de
  console sans autorisation correspondante.
- Tester les règles Firestore existantes : lecture/écriture d'un autre UID
  refusées, chemins hors périmètre refusés, historique immuable, révisions,
  budget d'écritures, transactions et révocation. Utiliser un émulateur ou
  des comptes de test dédiés ; aucune expérience destructive sur les données
  de Renax.
- Vérifier les quotas du plan Spark ; pas de mise à niveau Blaze ni d'autre
  achat implicite.

## 3. Parité des fonctions et non-régression

CI obligatoire sur le SHA exact du candidat (packaging, sécurité, audio,
nightly, native). Rejouer la matrice native complète sur le **build cloud** ;
les tests d'un APK AAPT/d8 local ne sont pas une preuve de parité du nouveau
build. Ne pas assouplir les assertions pour obtenir des tests verts.

Couvrir tous les modules de `function-matrix.json`, thèmes et langues,
orientation portrait/paysage, affichage, tempos, métriques, polyrythmies,
séquenceur, multipiste, entraînements, Track, presets, undo, guide FR/EN,
exports audio/MIDI/JSON et imports valides/invalides, continuité et reprise
d'horloge, arrière-plan, batterie, hors ligne et redémarrage.

Parcours cloud : Google (choix du compte, annulation/retry), email (inscription,
connexion, récupération, vérification), liaison explicite, rester connecté ou
non, déconnexion/reconnexion, changement de compte, aucune fuite de données
ou de callback d'une session précédente, fusion non destructive, conflit sur
deux appareils, sauvegardes hors ligne et resynchronisation exactement une
fois, interruptions/reprises, plafonds, partages et révocation. Tester aussi
l'échec d'attestation, du réseau et des quotas et confirmer le maintien des
fonctions locales.

## 4. Samsung S23 physique (candidat signé exact)

- Vérifier le SHA-256 du fichier, installation/mise à jour sans perte,
  démarrage à froid et rotation, navigation tactile, écran/veille.
- Exécuter les parcours du compte avec le consentement du titulaire, puis
  vérifier le mode avion et la reprise.
- Écouter les banques, le guide vocal et le décompte Track, évaluer le clic
  stable en arrière-plan et après retour, route Bluetooth et latence réelle ;
  vérifier les fichiers exportés sur l'appareil.
- Enregistrer version Android/WebView, résultat, anomalies, logs expurgés et
  preuves pour chaque essai. Aucun test non réalisé ne peut être noté PASS.
- Si un correctif est nécessaire, reconstruire et signer : nouvelle empreinte,
  audit statique du nouvel APK et tests pertinents de non-régression.

## 5. Revue indépendante et décision

Le réviseur qui n'a pas écrit les correctifs relit les différences, le graphe
des dépendances, les preuves réelles, les risques de données et la couverture.
Chaque blocage ou test manquant reste explicitement ouvert. Après l'ensemble
des validations, seulement, livrer le fichier testé (même SHA-256). La fusion,
le déploiement Web et une éventuelle distribution Play suivent leurs
autorisations et contrôles propres ; ils ne sont pas équivalents à l'audit APK.
