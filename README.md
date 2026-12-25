# Blind Test Live

Application de blind test en direct : interface joueur, console administrateur et écran public. Le serveur pilote les questions, les scores et la lecture audio ; les interfaces utilisent Socket.IO.

## Installation et lancement

Installer Node.js 22.12 ou une version supérieure, puis ouvrir PowerShell dans ce dossier :

```powershell
npm ci
npm run build
$env:ADMIN_PASSWORD = "choisir-une-phrase-secrete-longue-et-unique"
npm start
```

Le mot de passe est obligatoire, comporte au moins 12 caractères et ne doit pas être partagé avec les joueurs. Il est à définir à nouveau dans chaque terminal ; ne le mettez pas dans le code. Ouvrir :

- Joueur : `http://localhost:3001/`
- Administration : `http://localhost:3001/admin`
- Écran public : `http://localhost:3001/public`

Pour permettre aux téléphones de rejoindre la partie sur un réseau local de confiance, ouvrir l'écran public en utilisant l'adresse réseau du serveur plutôt que `localhost` : le QR code reprend exactement l'adresse affichée. Les appareils doivent pouvoir joindre le port du serveur. Pour un déploiement accessible sur un réseau non fiable, utiliser HTTPS/WSS et un proxy sécurisé ; ne pas exposer le serveur HTTP directement sur Internet.

## Organiser une partie

1. Connectez-vous à l'administration, créez une manche puis ajoutez une question, ses quatre réponses, la bonne réponse et un MP3 (15 Mio maximum).
2. Ouvrez l'écran public, faites rejoindre les joueurs, puis sélectionnez une question et lancez-la.
3. La question dure 30 secondes. Une réponse correcte rapporte de 1 000 à 0 point, proportionnellement au temps restant à sa réception par le serveur, arrondi à l'entier. Une réponse incorrecte ou absente rapporte 0 point. La première réponse est verrouillée.
4. La bonne réponse et les points sont révélés automatiquement à la fin des 30 secondes. Le classement et le podium sont pilotés depuis la console. La réinitialisation remet les scores à zéro et permet de modifier les questions ou de les rejouer.

Le navigateur peut demander d'activer le son sur chaque appareil. Les commandes de lecture de la console affectent tous les appareils ayant activé le son ; elles ne modifient pas le chronomètre. La latence réseau et le décodage peuvent introduire un léger décalage. Évitez les fichiers MP3 dont le nom ou les métadonnées révèlent la réponse.

Les manches et fichiers MP3 sont conservés dans `server\data` ; les joueurs, scores et sessions sont en mémoire et disparaissent au redémarrage. Prévoir des sauvegardes de ce répertoire et surveiller son espace disque. L'application fonctionne sur une seule instance serveur.

## Vérification et développement

```powershell
npm test
npm run build
```

Les tests serveur comprennent 80 connexions simultanées. Pour le développement, lancer d'abord `npm start` avec `ADMIN_PASSWORD` et `$env:ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"`, puis `npm run dev` dans un second terminal. La configuration de sécurité, les limites et le contrat réseau sont décrits dans [server/README.md](server/README.md).
