*Extrait condensé du support étudiant, réécrit avec des blocs d'activité.*

> [!perimetre]
> Le modèle OSI est au programme. La comparaison avec TCP/IP, l'encapsulation et la démarche de diagnostic sont des **compléments pédagogiques**.

# Une page Web ne s'affiche pas : par où commencer ?

Un ordinateur est connecté au Wi-Fi, mais son navigateur n'arrive pas à ouvrir une page. Plusieurs causes sont possibles : pas de liaison, pas d'accès à un autre réseau, service arrêté… Tester au hasard fait perdre du temps : **il faut une méthode pour séparer les fonctions qui interviennent dans la communication.**

```quiz
question: L'ordinateur détecte un réseau Wi-Fi. Cela prouve-t-il que le serveur Web fonctionne ?
- [ ] Oui, la connexion est établie
- [x] Non, cela prouve seulement qu'une liaison radio est disponible
- [ ] Oui, à condition que le signal soit fort
explication: Détecter un réseau concerne les couches basses. Pour afficher la page, il faut aussi un adressage correct, un acheminement, un transport et un service Web qui répond.
indice: Pensez à toutes les étapes entre le signal radio et l'affichage de la page.
duree: 2 min
```

# Pourquoi des standards ?

Un ordinateur, un switch et un point d'accès de trois fabricants différents peuvent communiquer, parce qu'ils respectent des **standards** : des spécifications communes qui garantissent l'**interopérabilité**.

| Organisme | Rôle général | Exemple |
|---|---|---|
| ISO/IEC | Normes internationales, modèle OSI | Modèle OSI |
| IEEE | Technologies de réseau local | Ethernet, Wi-Fi |
| IETF | Protocoles d'Internet, publiés en RFC | IP, TCP, HTTP |

# Le modèle OSI en sept couches

Le modèle OSI décrit des **fonctions**, pas des appareils. Chaque couche rend un service à la couche du dessus.

```simulation
modele: osi
```

> [!analogie]
> Envoyer un colis : on rédige le contenu, on l'emballe, on écrit l'adresse, puis le transporteur l'achemine.
> **Limite :** un colis ne se découpe pas en morceaux réassemblés à l'arrivée, alors que des données peuvent l'être.

```association
consigne: Associez chaque situation à la couche OSI la plus directement concernée.
- Un câble réseau est débranché. = 1 · Physique
- Un switch transmet une trame vers le port de l'adresse MAC de destination. = 2 · Liaison de données
- Un routeur choisit vers quel réseau acheminer un paquet. = 3 · Réseau
- Les données doivent être remises au programme qui écoute sur le port 443. = 4 · Transport
- Le navigateur envoie une requête pour obtenir une page. = 7 · Application
distracteur: 5 · Session
distracteur: 6 · Présentation
indice: Demandez-vous quelle information est manipulée : des bits, une adresse MAC, une adresse IP, un port ou un service ?
indice: Les adresses MAC concernent la couche 2, les adresses IP la couche 3.
indice: Un port identifie un programme : c'est le rôle de la couche transport.
explication: Physique = signaux ; Liaison = trames et MAC ; Réseau = IP et acheminement ; Transport = ports ; Application = services demandés par l'utilisateur.
duree: 5 min
```

---

# TCP/IP : le modèle utilisé sur Internet

| TCP/IP (convention du cours) | Couches OSI correspondantes | Exemples |
|---|---|---|
| Application | 7 · 6 · 5 | HTTP, DNS |
| Transport | 4 | TCP, UDP |
| Internet | 3 | IP |
| Accès réseau | 2 · 1 | Ethernet, Wi-Fi |

> [!attention]
> La correspondance entre les deux modèles est **indicative** : certains ouvrages présentent TCP/IP en 5 couches.

# L'encapsulation

À l'émission, chaque couche ajoute ses informations de contrôle (en-tête) aux données reçues de la couche supérieure. À la réception, le chemin inverse retire ces informations.

```simulation
modele: encapsulation
```

```ordre
consigne: Remettez dans l'ordre les étapes de l'encapsulation, à l'émission.
1. L'application produit les données (requête HTTP)
2. La couche transport ajoute l'en-tête TCP : on obtient un segment
3. La couche réseau ajoute l'en-tête IP : on obtient un paquet
4. La couche liaison ajoute l'en-tête et la remorque Ethernet : on obtient une trame
5. La couche physique transmet les bits
indice: On part de ce que produit l'application et on descend vers le support physique.
statut: complement
duree: 3 min
```

# À retenir

> [!retenir]
> - Un modèle décrit des **fonctions**, pas des appareils.
> - OSI : 7 couches ; TCP/IP : 4 couches dans ce cours.
> - Encapsulation à l'émission, désencapsulation à la réception.

```quiz
question: Un `ping` réussi vers un serveur prouve-t-il que son site Web fonctionne ?
- [ ] Oui, le serveur répond
- [x] Non, il prouve une communication IP avec la machine, pas le service Web
- [ ] Oui, si le temps de réponse est inférieur à 10 ms
explication: `ping` utilise ICMP. Le service Web (HTTP, port 80 ou 443) doit être testé séparément.
indice: Quel protocole `ping` utilise-t-il ? Est-ce celui du site Web ?
```
