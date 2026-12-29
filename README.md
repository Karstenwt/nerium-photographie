# Nerium Photographie

Site Next.js, React et CSS personnalisé.

## Développement

Depuis `mon-site-photo` :

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
```

Arrêter le serveur de développement avant de lancer `npm run build` dans le même dossier : les deux commandes écrivent dans `.next`. Pour les exécuter simultanément, utiliser une copie de travail séparée avec ses propres dépendances et son propre cache.

## Formulaire de contact

Configurer ces variables dans `.env.local` et chez l’hébergeur, sans les committer :

| Variable | Rôle |
| --- | --- |
| `RESEND_API_KEY` | Clé privée Resend, obligatoire. |
| `CONTACT_FROM_EMAIL` | Expéditeur, par exemple `Nerium Photographie <contact@votre-domaine.fr>`. Utiliser un domaine vérifié dans Resend en production. |
| `CONTACT_TO_EMAIL` | Destinataire des demandes. Par défaut : adresse du photographe déjà utilisée par le site. |

Sans `CONTACT_FROM_EMAIL`, l’expéditeur reste `onboarding@resend.dev`. Cette adresse de test ne permet d’envoyer qu’à l’adresse associée au compte Resend : les confirmations aux visiteurs nécessitent un domaine vérifié. Voir la [documentation Resend](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

Le serveur valide les cinq champs, refuse les requêtes de plus de 24 Kio et échappe le contenu inséré dans les e-mails HTML. La notification au photographe doit être acceptée par Resend avant l’envoi de la confirmation. Si seule la confirmation échoue, l’interface indique que la demande a été transmise, sans inviter à la renvoyer. Une acceptation par Resend ne garantit pas la livraison en boîte de réception.

Une protection élémentaire limite les soumissions valides à 3 par adresse e-mail et à 20 au total par fenêtre de 15 minutes. Elle est conservée en mémoire dans chaque instance et se réinitialise au redémarrage. Pour un hébergement à plusieurs instances ou une protection renforcée contre le spam, utiliser une limitation partagée ou une protection au niveau de l’hébergeur. Un champ piège complète cette protection.

`npm test` utilise le module de test natif de Node.js et simule le fournisseur d’e-mails : aucun e-mail réel n’est envoyé. Un essai réel reste nécessaire après configuration de Resend.
