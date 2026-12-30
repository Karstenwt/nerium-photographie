# Consignes de travail

Ce site est utilisé en production. Préserver les processus et les fichiers de l’environnement actif pendant les vérifications.

- Examiner le statut Git et les consignes du dépôt avant toute modification. Préserver le travail déjà présent.
- Travailler sur une branche dédiée pour les corrections.
- Effectuer les installations et compilations de contrôle dans une copie isolée lorsque le serveur actif utilise le même dossier. Ne pas lancer un build concurrent sur son cache `.next`.
- Vérifier les changements avec les contrôles adaptés. Distinguer les tests locaux, les essais d’envoi réel d’e-mails et la validation du site déployé.
- Pour un changement visuel, appliquer le rendu au serveur local sur le port 3000 et laisser l’utilisateur le voir. Attendre sa validation avant de créer le commit correspondant. Les compilations de contrôle restent isolées du cache du serveur actif.
- Après une correction validée, créer un commit cohérent avec un titre explicite. Si l’utilisateur choisit de committer lui-même, fournir le titre proposé et la liste des fichiers concernés.
- Toute publication vers GitHub, notamment un push, une création de pull request ou une fusion, nécessite une confirmation explicite de l’utilisateur. L’autorisation d’un commit local ne vaut pas autorisation de publier.
- Rédiger les messages de commit dans le style du mainteneur, sans mention ni attribution à un outil d’assistance.
- Dans le compte rendu, indiquer ce qui a changé, les vérifications, la branche, les titres et identifiants des commits, ainsi que l’état du push et du déploiement.
- Signaler les modifications situées hors du dépôt et les limites restant à valider.
- Ne jamais committer de secrets, de fichiers `.env`, de dépendances installées ou de caches de compilation.
