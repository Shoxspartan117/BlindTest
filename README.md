# Blind Test Live

Blind Test Live utilise GitHub Pages pour l’interface et Supabase pour l’authentification, les questions, les réponses, les scores et la synchronisation en temps réel. Aucun serveur Node.js à héberger et aucun fichier audio n’est envoyé à Supabase : les morceaux sont lus depuis l’ordinateur administrateur et diffusés dans la salle.

## Configurer Supabase

Le projet Supabase utilisé par Escape Pornic peut être réutilisé. Les tables de ce jeu sont préfixées `blind_test_` pour éviter les collisions avec les tables existantes.

1. Dans **Authentication → Providers**, activez **Anonymous sign-ins** et **Email**.
2. Dans **SQL Editor**, exécutez une seule fois les migrations dans l'ordre : [`20261225000000_blind_test.sql`](supabase/migrations/20261225000000_blind_test.sql), [`20261225000001_safe_score_updates.sql`](supabase/migrations/20261225000001_safe_score_updates.sql), puis [`20261225000002_reset_players.sql`](supabase/migrations/20261225000002_reset_players.sql). Si certaines sont déjà installées, exécutez uniquement les suivantes.
3. Dans **Authentication → Users**, créez l’utilisateur administrateur avec son adresse e-mail et un mot de passe fort.
4. Dans **SQL Editor**, autorisez ce compte comme administrateur en remplaçant l’adresse :

   ```sql
   insert into public.blind_test_admin_users (user_id)
   select id from auth.users
   where lower(email) = lower('admin@example.com')
   on conflict (user_id) do nothing;
   ```

5. Dans **Project Settings → API**, copiez l’URL du projet et la clé publique `anon` (ou `publishable`). Ne mettez jamais une clé `service_role` dans le navigateur.

Les réponses correctes et les données de réponse sont protégées par RLS. Le rôle public ne peut ni lire les bonnes réponses pendant la question ni modifier les scores ; une fonction PostgreSQL vérifie l’horodatage serveur et calcule les points. La migration publie les changements de partie et de classement à Realtime. Un appel d’état de l’écran administrateur ou public déclenche la révélation à l’échéance si nécessaire.

## Configurer et publier GitHub Pages

Dans le dépôt `Shoxspartan117/BlindTest`, ouvre **Settings → Secrets and variables → Actions → Variables** et ajoute :

- `VITE_SUPABASE_URL` : URL du projet Supabase ;
- `VITE_SUPABASE_ANON_KEY` : clé publique `anon` ou `publishable`.

Ces deux valeurs sont publiques dans une application navigateur. Leur sécurité dépend des politiques RLS ; ne publie jamais la clé `service_role` ni le mot de passe administrateur.

Dans **Settings → Pages**, sélectionne **GitHub Actions**. Le workflow `.github/workflows/pages.yml` installe les dépendances, lance les tests, construit la base URL du dépôt et publie `dist/`. Les modifications sur `main` republient le site automatiquement.

Dans Supabase **Authentication → URL Configuration**, règle l’URL du site sur `https://shoxspartan117.github.io/BlindTest/` et ajoute cette adresse aux URL autorisées. Pour tester localement, copie `.env.example` vers `.env.local`, renseigne les mêmes deux valeurs et lance :

```powershell
npm ci
npm run dev
```

URL du jeu : `https://shoxspartan117.github.io/BlindTest/`  
Console administrateur : `https://shoxspartan117.github.io/BlindTest/admin`  
Écran public : `https://shoxspartan117.github.io/BlindTest/public`

## Jouer dans une salle

1. Sur ordinateur, ouvre la console avec Chrome ou Edge, puis prépare tes manches et questions. Pour chaque question, sélectionne un fichier MP3 ou FLAC : seul un lien vers ce fichier est mémorisé par le navigateur, sans copier son contenu. Le navigateur peut demander de confirmer l’accès lors d’une prochaine session. Si le fichier est déplacé ou si tu changes d’ordinateur ou de navigateur, sélectionne-le à nouveau.
2. Branche l’ordinateur administrateur à la sonorisation de la salle. Les joueurs et l’écran public se connectent au site en HTTPS et écoutent la musique dans la salle.
3. Jusqu’à 80 joueurs rejoignent avec un pseudo et répondent depuis leur téléphone. Les réponses sont verrouillées côté base.
4. Une question dure exactement 30 secondes. Une réponse correcte rapporte `arrondi(1 000 × temps restant / 30 000 ms)` points ; une réponse incorrecte ou absente rapporte 0. Le chronomètre et les scores utilisent exclusivement l’horloge PostgreSQL.
5. La bonne réponse apparaît après l’échéance. L’administrateur peut afficher le classement, terminer la partie ou réinitialiser la session : les réponses, scores et joueurs sont retirés, mais les questions et références aux fichiers audio sont conservées. Les joueurs doivent rejoindre à nouveau.

Le forfait Supabase gratuit annonce 200 connexions Realtime simultanées, ce qui couvre 80 joueurs et les écrans associés, sous réserve des quotas en vigueur. Un projet gratuit peu actif peut être mis en pause. Consulte [les limites Realtime](https://supabase.com/docs/guides/realtime/limits) et [la politique de mise en pause](https://supabase.com/docs/guides/platform/free-project-pausing) avant une partie importante.

Les anciens MP3 déjà enregistrés dans le navigateur restent utilisables. Pour supprimer leur copie du stockage du navigateur, modifie chaque question, sélectionne son fichier sur le PC et enregistre la question. Ne déplace pas le fichier ensuite. Les participants doivent être dans la salle : cette version ne diffuse pas le son aux joueurs distants.
