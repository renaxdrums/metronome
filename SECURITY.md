# Protection du métronome

La lecture, le tempo et les clics musicaux restent locaux et sans limitation de
fréquence. Les limites concernent les données importées et la sauvegarde cloud.

## Sauvegarde distante

Les règles Firestore séparent les comptes, vérifient les champs, les révisions,
les horodatages serveur et l’historique atomique. Chaque charge utile est limitée
à 800 000 caractères. Le nouveau budget impose au serveur un maximum de **120
opérations de sauvegarde par compte et par fenêtre de 60 secondes**. Une opération
écrit un élément et son historique, avec une autorisation liée à cet élément et
à son identifiant d’opération. Une seule autorisation ne permet pas de modifier
plusieurs éléments. Les modifications refusées restent dans la file locale.

Le client compatible est publié avant les règles renforcées. Les anciennes règles
refusent la lecture du nouveau document d’autorisation ; dans ce seul cas, le
client conserve le protocole précédent. Les règles restent toujours l’autorité
qui décide si une écriture est autorisée. Dès que les nouvelles règles sont en
place, l’autorisation est obligatoire et aucun interrupteur de désactivation
n’est proposé au client.

## Partage de playlists

Chaque création ou mise à jour d’un lien consomme une autorisation de
`users/{uid}/limits/shares`, écrite dans la même transaction que le lien : au
plus **60 écritures de partage par compte et par minute** et **100 liens créés
par compte**. Les mises à jour d’un lien existant ne comptent pas comme un
nouveau lien. Une autorisation ne vaut que pour un seul lien et ne peut être ni
écrite seule ni remise à zéro avant la fin de sa fenêtre. La révocation vide le
contenu de la playlist ; seul un document vide et inaccessible subsiste.
Comme pour les sauvegardes, le client est publié avant les règles : les anciennes
règles refusent la lecture de l’autorisation et le client écrit alors le lien seul.

## Suppression du compte

Le client ne supprime jamais lui-même de document Firestore. Après une nouvelle
authentification (mot de passe ou Google), « Supprimer mon compte » désactive et
vide tous les liens de l’utilisateur, puis supprime le compte Firebase Auth.
L’extension Firebase **Delete User Data** efface ensuite `users/{UID}`
récursivement côté serveur. Les copies locales de l’appareil sont conservées.

Mise en service, dans cet ordre :

1. Installer l’extension *Delete User Data* (offre Blaze requise), chemin
   Firestore `users/{UID}`, mode de suppression **récursif**.
2. Vérifier avec un compte de test : sauvegarde, historique et lien public créés,
   puis compte supprimé, `users/{uid}` vide, lien refusé, autre compte intact.
3. Passer `accountDeletionEnabled` à `true` dans `firebase-config.js` et publier.
4. Déclarer l’URL du site comme lien de suppression des données dans Play Console.

Tant que l’extension n’est pas installée, le bouton reste désactivé dans les options du compte : l’interface ne
promet jamais un effacement que le serveur n’effectue pas.

## Ordre de déploiement des règles

Publier d’abord le site (client compatible), attendre la mise à jour du service
worker, puis déployer `firestore.rules`. Les règles se testent localement avec
`firebase emulators:exec --only firestore --project demo-renax-backup
"node tests/firebase/rules.test.mjs"` (Java 21 requis).

## Contrôles de console à maintenir

- App Check : `ENFORCED` pour Firestore (vérifié le 24/11/2026) ; activer aussi
  Authentication après contrôle des connexions e-mail et Google.
- Clé API web restreinte aux référents `renaxdrums.github.io` dans Google Cloud.
- Protection contre l’énumération des e-mails active ; règle de mot de passe
  d’au moins 10 caractères dans Authentication.
- Play App Signing activé ; clé d’envoi et mot de passe sauvegardés hors du PC.

App Check/reCAPTCHA Enterprise est configuré pour le domaine officiel. Le code
seul ne l’impose pas : l’activation `ENFORCED` du service Firestore doit être
vérifiée dans Firebase après publication du client et contrôle de l’attestation.
Une page ancienne doit être rechargée après activation des nouvelles règles.

## Imports et affichage

Le fichier JSON est limité à 5 Mo. Sa structure est bornée avant copie et rendu :
200 000 valeurs, 32 niveaux, clés dangereuses refusées, au plus 128 playlists,
2 048 morceaux par playlist et 1 024 sections par morceau. Noms, identifiants et
libellés ont des longueurs maximales. Les noms sont rendus comme texte.
La CSP de production limite les origines ; les dépendances sont versionnées.
Les sources Google sont limitées par chemin (`/firebasejs/`, `/recaptcha/`) :
les points JSONP du reste de `www.google.com` ne peuvent pas servir à contourner
la CSP, et les images distantes se limitent à reCAPTCHA. GitHub Pages ne permet
pas l’en-tête `frame-ancestors` : un script en tête de page masque l’application
quand elle est intégrée par un autre site, sans bloquer les cadres de même
origine utilisés par le rendu MP3 et l’aperçu des voix.
Dependabot prépare des mises à jour hebdomadaires npm et GitHub Actions.

## Android

L’APK contient le site sur une origine HTTPS virtuelle locale. Les accès
`file://`, les accès universels aux fichiers, le trafic HTTP clair, le débogage
WebView et les sauvegardes automatiques Android sont désactivés. Aucun
`JavascriptInterface` global n’est exposé. Un port de messages est transmis à
la page principale de confiance pour les exports. Leur taille est bornée par
l'espace réellement disponible dans le cache privé Android, avec une réserve
pour le système. Un transfert inactif pendant 60 secondes ou durant plus de
24 heures est abandonné et son fichier temporaire supprimé ; les fichiers
laissés par un arrêt brutal sont supprimés après 24 heures lors d’un démarrage. Le choix de
destination reste soumis au sélecteur Android, sans délai pendant ce choix.
L’application n’effectue pas de synchronisation
cloud embarquée ; la gestion du compte ouvre le site officiel dans le navigateur.

## Limites

Ce durcissement n’est pas une certification d’invulnérabilité. App Check et le
budget d’écriture ne constituent ni un quota de lectures ni un plafond de
facturation. Les comptes ou jetons compromis restent un risque ; l’hébergement
statique dépend de GitHub. Protéger le compte propriétaire par MFA et conserver
la clé de signature Android dans un emplacement privé. Aucun secret administratif,
jeton, mot de passe ou clé de signature ne doit entrer dans le dépôt.

Les essais d’abus sont effectués dans un émulateur isolé ; aucun test de saturation
n’est exécuté sur le site public. Le rapport de livraison distingue les protections
effectivement déployées des configurations préparées.
