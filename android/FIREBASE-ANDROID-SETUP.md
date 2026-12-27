# Connexion et synchronisation : écart restant dans l’APK

Le site utilise le projet Firebase `renax-metronome`, la connexion Google ou
email et App Check reCAPTCHA Enterprise. La compilation de l’APK remplace
actuellement cette configuration par `null` et masque les commandes du compte.
L’ouverture du site externe ne synchronise pas les données locales de l’APK.
Ce comportement n’est pas une équivalence fonctionnelle avec le site.

Pour préparer une intégration Android native avec Google et App Check, il faut
la configuration publique Android du même projet (`google-services.json`).
Une configuration Android mise à jour a été reçue : son préflight hors ligne
est passé, y compris le client OAuth Android correspondant au SHA-1 RENAX.
Cela ne confirme pas encore la signature effective ni l'attestation. Ne fournir
aucune clé privée de compte de service ou clé administrative.

Identité de l’application à enregistrer dans le projet existant :

- Projet Firebase : `renax-metronome` (numéro `28917169589`).
- Package : `com.renaxdrums.metronome`.
- Identifiant d’application Firebase Android :
  `1:28917169589:android:3e9ec9feca748530d32dfc`.
- Certificat de signature RENAX conservé, SHA-1 (client OAuth Android) :
  `6A:AC:89:56:FF:0C:89:EF:F2:DE:89:0F:0C:30:86:7B:F6:09:87:14`.
- Certificat de signature RENAX conservé, SHA-256 :
  `59:5E:5C:26:0D:9E:1F:E7:AE:B2:08:B5:9C:FF:87:3C:28:EB:93:3F:56:F1:26:90:67:C1:98:78:C7:1E:AA:2A`.
- Les comptes et les données doivent rester dans le projet existant ; ne pas
  créer une seconde base ou modifier les règles de synchronisation au hasard.

## Préflight de la future compilation cloud (hors ligne)

Le build SDK Android isolé doit refuser toute configuration ne passant
pas ce contrôle avant le traitement de ses ressources Firebase. Les scripts APK
et QA locaux actuels restent inchangés et ne l'utilisent pas : ils produisent
toujours un APK sans compte cloud.

Conserver le fichier téléchargé hors du dépôt (les copies
`google-services*.json` sont aussi ignorées par Git). Exécuter depuis la racine :

```powershell
python android/firebase_preflight.py /chemin/prive/google-services.json
```

Le contrôle exige le projet, son numéro, le package et l'identifiant
d'application attendus. Il vérifie la présence d'une clé d'API dans la
configuration (pas sa validité côté serveur), le premier client OAuth Web
(type 3) et un client OAuth Android (type 1) associé au package et au SHA-1
RENAX. Code retour : 0 = contrôle du JSON réussi ; 1 = fichier ou contenu
rejeté ; 2 = utilisation incorrecte. Les erreurs ne révèlent aucune valeur du
fichier ni son chemin.

Tests unitaires sur configurations fictives, sans réseau ni identifiants réels :

```powershell
python -m unittest discover -s android/qa -p test_firebase_preflight.py
```

Un résultat positif ne prouve ni l'identité de signature de l'APK produit,
ni l'inscription SHA-256 et la disponibilité de Play Integrity/App Check,
ni la connexion Google effective. Ces contrôles restent obligatoires sur la
version signée et le téléphone réel. La compilation du premier projet Gradle isolé avec les SDK réels a réussi
le 28/12/2026 sur le SHA ac401ce8, à l'aide d'une configuration fictive.
Le raccordement natif nécessite une nouvelle compilation et des essais réels.

Architecture en cours : Google via Credential Manager, Auth et Firestore SDK
natifs, App Check Play Integrity avant les opérations cloud. Aucun jeton ni
justificatif OAuth n’est transmis au document HTTPS local. Un port distinct du canal d'export est préparé pour relier les services natifs
au document local d'origine vérifiée ; le mode local et le stockage existants
restent en place. La validation de bout en bout reste obligatoire. L’attestation App Check Android doit être configurée pour le
mode de distribution réel de l’APK ; le contrôle web reCAPTCHA ne doit pas être
simplement désactivé ou contourné.

Validation attendue : création/connexion email, Google, déconnexion, choix
« rester connecté », séparation des données entre comptes, premier import sans
écraser les données distantes, modification hors connexion puis synchronisation,
conflits et gestion des erreurs. La connexion Google réelle exige aussi un essai
avec consentement du titulaire du compte.

Tant que cette intégration et ces contrôles ne sont pas faits, la matrice native
conserve `cloud_account: not_implemented_in_current_apk` et ne revendique pas que
toutes les fonctions attendues sont validées.

## Audit avant livraison

Voir [contrôle du candidat signé](qa/SIGNED-APK-AUDIT.md). Aucun test statique
ou APK local ne valide l'authentification cloud. La clé de signature d'origine,
l'intégration du pont et de l'outbox, les tests de sécurité et sur S23 restent
obligatoires. Ne pas publier ni activer la facturation à ce stade.
