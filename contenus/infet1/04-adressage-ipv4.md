*Extrait condensé du support étudiant, réécrit avec des blocs d'activité.*

# Une adresse IPv4

Une adresse IPv4 compte **32 bits**, écrits sous forme de 4 octets séparés par des points. Chaque octet vaut de 0 à 255. Le **masque** (ou préfixe, comme `/24`) indique quelle partie désigne le réseau et quelle partie désigne l'hôte.

```simulation
modele: masque
```

# Lire un réseau /24

| Information | Valeur pour 192.168.10.0/24 |
|---|---|
| Adresse de réseau | 192.168.10.0 |
| Adresses d'hôtes | 192.168.10.1 → 192.168.10.254 |
| Adresse de diffusion | 192.168.10.255 |

```reponse
question: Pour l'adresse `192.168.42.17/24`, complétez les informations du réseau.
type: ipv4
- Adresse de réseau = 192.168.42.0
- Première adresse d'hôte = 192.168.42.1
- Dernière adresse d'hôte = 192.168.42.254
- Adresse de diffusion = 192.168.42.255
indice: En /24, les trois premiers octets désignent le réseau.
indice: L'adresse de réseau a sa partie hôte à 0 ; l'adresse de diffusion a sa partie hôte à 255.
explication: Le réseau est 192.168.42.0 ; les hôtes vont de .1 à .254 ; la diffusion est .255.
duree: 4 min
```

```reponse
question: Combien d'adresses peuvent être attribuées à des hôtes dans un réseau /24 ?
type: nombre
attendu: 254
erreur: 256 => 256 est le nombre total d'adresses : retirez l'adresse de réseau et l'adresse de diffusion.
erreur: 255 => Il faut retirer deux adresses : celle du réseau et celle de diffusion.
indice: Un /24 laisse 8 bits pour l'hôte, soit 256 combinaisons.
```

# Même réseau ou non ?

```simulation
modele: sous-reseau-24
```

---

# La passerelle par défaut

- Destination **dans le même sous-réseau** : l'envoi est direct.
- Destination **dans un autre réseau** : le poste envoie à la **passerelle** (un routeur).

> [!analogie]
> La passerelle est comme la sortie d'un immeuble : pour rendre visite à un voisin de palier, inutile de sortir ; pour aller dans une autre rue, on passe par la porte d'entrée.
> **Limite :** un routeur choisit activement une route, alors qu'une porte ne décide de rien.

```quiz
question: Un poste en `192.168.1.20/24` veut joindre `8.8.8.8`. À qui envoie-t-il le paquet ?
- [ ] Directement à 8.8.8.8
- [x] À sa passerelle par défaut
- [ ] À l'adresse de diffusion 192.168.1.255
explication: 8.8.8.8 n'est pas dans le réseau 192.168.1.0/24 : le paquet est remis à la passerelle, qui l'achemine.
indice: Comparez les trois premiers octets des deux adresses.
```

# Lire une configuration

```terminal illustratif
C:\> ipconfig
Carte Ethernet Ethernet :
   Adresse IPv4. . . . . . . . . . . . . .: 192.168.1.20
   Masque de sous-réseau. . . . . . . . . : 255.255.255.0
   Passerelle par défaut. . . . . . . . . : 192.168.1.1
```

Mettez en pratique avec le [TP 4.1](#item:tp-4-1).
