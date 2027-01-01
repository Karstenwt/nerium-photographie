# Nerium Photographie

Site Next.js, React et CSS personnalisé.

Node.js 20.9 minimum est requis par la version de Sharp utilisée. Le projet est vérifié localement avec Node.js 22.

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

## Contrôles automatiques

Le workflow `.github/workflows/ci.yml` s’exécute sur chaque pull request vers `main`, à chaque push sur `main` et manuellement depuis l’onglet Actions de GitHub. Sous Ubuntu et Node.js 22, il installe les dépendances avec `npm ci`, lance ESLint sans avertissement accepté, les tests, la vérification de syntaxe Bash et la compilation de production.

Les tests simulent les e-mails et les téléchargements de photos. Aucune clé Resend ni variable de production n’est fournie au workflow. Les actions sont verrouillées sur des commits précis, le jeton GitHub dispose de droits de lecture et le cache conserve les téléchargements npm. Les exécutions dépassées d’une même branche sont annulées.

Attendre la réussite de « Qualité et compilation » et de Vercel avant de fusionner. Vercel assure le déploiement de production après fusion dans `main`. Ce workflow ajoute un statut de vérification ; les règles de protection de branche restent configurées séparément dans GitHub.

## Points d’entrée des pages

L’accueil est défini dans `src/app/(public)/page.js`, avec les composants interactifs spécialisés comme `HeroSection` et `StatsBar`. Le portfolio est défini dans `src/app/(public)/portfolio/page.js` ; son filtre interactif est `PortfolioFilter.jsx`. Les listes de galeries restent rendues côté serveur.

Les copies temporaires de styles sous `src/app/styles/*.tmp` sont ignorées par Git. Modifier les feuilles CSS importées par `src/app/globals.css`.

## Maintenance des dépendances

Next.js et `eslint-config-next` sont alignés sur 15.5.31, avec React et React DOM sur 19.1.10. Le verrouillage inclut Sharp 0.35.6 et les mises à jour compatibles des dépendances transitives.

La surcharge ciblée `overrides.next.postcss` impose PostCSS 8.5.35 : Next.js 15.5.31 déclare encore la version 8.4.31, concernée par des [avis de sécurité](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp). Réexaminer cette surcharge lors des prochaines mises à jour de Next.js. Les vérifications de compatibilité couvrent la compilation CSS et l’optimisation d’une image AVIF.

Exécuter `npm audit` dans l’application et dans le dossier parent pour contrôler les deux fichiers de verrouillage. Le résultat décrit les avis connus au moment du contrôle, sans garantir l’absence de toute vulnérabilité.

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

Le formulaire expose son étape et sa progression aux technologies d’assistance. Le focus passe au champ de l’étape courante, y compris après une erreur serveur, puis au titre du résultat après l’envoi. L’attente est annoncée par une zone de statut ; un verrou empêche les soumissions simultanées. Les réponses sont conservées lors d’un retour ou d’une nouvelle tentative.

`npm test` utilise le module de test natif de Node.js et simule le fournisseur d’e-mails : aucun e-mail réel n’est envoyé. Un essai réel reste nécessaire après configuration de Resend.

## Carte des mariages

Le fond standard OpenStreetMap remplace CARTO et ne nécessite aucune clé API. Les marqueurs et leurs infobulles restent gérés par Leaflet ; ses styles sont servis par l’application.

Un filtre CSS appliqué uniquement aux tuiles donne un fond sombre et désaturé. Les marqueurs, les contrôles et les attributions gardent leurs propres couleurs.

La vue d’ouverture remplit le cadre, sans répétition du fond, avec les lieux de mariage visibles en France et dans l’Oregon. Son zoom minimal est calculé pour couvrir toute la surface sans marges vides. Le cadrage s’adapte à l’écran et préserve le zoom choisi par le visiteur lorsque les limites le permettent.

Le dézoom est limité à cette vue générale et rétablit le cadrage d’ouverture. À ce niveau, le déplacement à la souris est désactivé ; après un zoom, les déplacements sont autorisés à l’intérieur des limites du monde, sans débordement élastique.

Les tuiles sont demandées directement par le navigateur à `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. Conserver l’attribution visible, le cache HTTP du navigateur et l’envoi du référent. Ne pas ajouter de téléchargement massif ni de mode hors ligne. Le service public n’offre pas de garantie de disponibilité ; voir sa [politique d’utilisation](https://operations.osmfoundation.org/policies/tiles/).

## Galeries photo

La grille utilise des aperçus WebP de 480 × 320 et 1200 × 800 pixels, recadrés au centre comme les vignettes du site. Le navigateur choisit la taille adaptée à l’écran et charge les images à proximité de la zone visible. Les fichiers AVIF originaux sont conservés et utilisés à l’ouverture d’une photo.

Après l’ajout ou la modification de photos dans une galerie :

```sh
npm run gallery:previews
```

Le script détecte les galeries utilisant `Gallery`, génère les aperçus dans `public/assets/images/gallery-previews` et actualise `src/data/gallery-previews.json`. Il réutilise les fichiers inchangés et ne modifie pas les originaux. Ajouter ensemble au commit les pages concernées, les originaux, les aperçus et le manifeste actualisé. La génération nécessite les dépendances de développement, dont Sharp. Elle se fait avant le déploiement ; aucune transformation distante n’est nécessaire pour ces vignettes.

L’agrandissement utilise une boîte de dialogue native : boutons précédent/suivant, flèches du clavier, fermeture avec Échap et retour du focus à la vignette. Vérifier le cadrage et la navigation sur ordinateur et mobile avant publication.

## Navigation et transitions

Les liens internes utilisent `TransitionLink`, construit sur `next/link`. Son gestionnaire `onNavigate` déclenche le voile de transition uniquement pour une navigation dans le même onglet vers une autre page. Les clics modifiés, les liens externes et les téléchargements gardent le comportement du navigateur ; les ancres et les liens vers la page courante passent directement par Next.js.

Le fournisseur `PageTransition` entoure les pages publiques. Il annule une navigation différée lorsqu’un autre lien est choisi ou lors d’un retour dans l’historique, et nettoie ses temporisateurs au démontage. Le voile est désactivé si le visiteur préfère réduire les animations. Ne pas réintroduire d’interception globale des clics sur les liens.

## Animations et accessibilité

La préférence `prefers-reduced-motion` est suivie en direct. Lorsqu’elle est activée, le diaporama, le tambour de mots, la parallaxe, les mots magnétiques et le curseur décoratif sont désactivés. Les chiffres s’affichent à leur valeur finale et les bandeaux de photos et de témoignages deviennent des grilles fixes, sans les copies nécessaires au défilement continu. Les apparitions au défilement gardent leur contenu visible.

Les effets de souris sont réservés aux périphériques avec survol et pointeur précis. Le curseur cesse sa boucle lorsque son anneau est stabilisé ; les particules et leurs temporisateurs sont supprimés au nettoyage. Le moteur magnétique est partagé entre les mots présents, puis arrêté et son canevas retiré lorsque le dernier mot disparaît. Les temporisateurs du tambour et de l’écran d’ouverture sont tous nettoyés.

Pour contrôler cette préférence dans Chrome, utiliser les outils de développement → More tools → Rendering → Emulate CSS media feature `prefers-reduced-motion`, puis choisir `reduce`. Vérifier aussi un retour au mode normal et plusieurs navigations depuis et vers l’accueil.

## Import des anciennes galeries Wix

`scripts/download_and_convert.sh` utilise désormais `import-gallery.mjs`, avec Node.js et la dépendance Sharp déjà présente dans l’application. Il ne nécessite plus Python, curl ni avifenc. L’extracteur Wix historique reste séparé et n’est jamais lancé automatiquement.

L’extraction concerne uniquement les anciennes pages au format Wix, pas les galeries de ce site Next.js. Elle nécessite Puppeteer, déclaré séparément dans `scripts/package.json` ; installer ces dépendances facultatives avec `npm install --prefix scripts` avant une extraction réelle.

Pour choisir les pages sources, préparer un fichier JSON contenant un tableau d’objets `{ "name": "nom-de-galerie", "url": "https://adresse-de-la-page" }`, puis lancer :

```sh
node scripts/extract_gallery.mjs --config /chemin/galeries-wix.json --output /tmp/gallery_results-new.json
```

Sans `--config`, les deux anciennes adresses inscrites dans le script sont utilisées. Sans `--output`, la destination reste `/tmp/gallery_results.json`. La sortie doit être un nouveau fichier : une liste existante n’est jamais écrasée. Toutes les galeries doivent être complètes et compatibles avec l’importeur avant la publication du JSON. Une erreur HTTP, une structure Wix absente ou ambiguë, ou une extraction incomplète renvoie un code d’erreur et ferme le navigateur. Le défilement s’arrête après cinq tentatives sans nouvelle photo ou cinquante tentatives au total. Ces contrôles ne constituent pas une validation sur une page Wix réelle : les essais du dépôt utilisent des données simulées.

La liste JSON doit contenir les galeries, leurs identifiants de médias Wix dans `mediaUrls` et un `totalItemsCount` cohérent. Les listes complètes sous `items[].mediaUrl` sont également acceptées. Les noms de fichiers suivent l’ordre de cette liste : conserver cet ordre lors d’une reprise.

Depuis l’application, commencer par la simulation :

```sh
npm run gallery:import -- --input /chemin/gallery_results.json
```

La simulation ne télécharge rien et ne crée aucun fichier. Pour importer les nouvelles photos :

```sh
npm run gallery:import -- --input /chemin/gallery_results.json --apply
```

Le dossier de destination par défaut est `public/assets/images/portfolio` de ce dépôt ; `--output /chemin/dossier` permet d’en choisir un autre. Le point d’entrée shell accepte les mêmes arguments, depuis n’importe quel dossier. Sans `--input`, la liste est lue dans `/tmp/gallery_results.json`, comme dans l’ancien outil.

L’import valide la liste complète et les destinations avant de commencer. Il conserve tous les AVIF existants, y compris ceux absents de la liste. Chaque nouvelle photo est orientée, limitée à 2400 pixels sans agrandissement, convertie en AVIF (qualité 60), décodée pour vérification puis publiée sans écrasement. Les téléchargements sont limités à 32 Mio et 30 secondes, avec deux conversions simultanées au maximum.

En cas d’échec, le script nettoie ses fichiers temporaires, signale la photo concernée et termine avec un code d’erreur. Les photos déjà importées restent disponibles ; relancer la même liste ne traite que les fichiers manquants. Après l’import, actualiser les pages concernées et lancer `npm run gallery:previews`, puis vérifier localement les galeries.

`npm test` inclut les essais d’import sur des images synthétiques et des téléchargements simulés, dans des dossiers temporaires. Ces tests ne téléchargent aucune photo réelle et ne modifient pas les galeries du site.
