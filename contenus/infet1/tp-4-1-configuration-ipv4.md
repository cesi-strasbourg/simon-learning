*TP de démonstration, rédigé pour montrer le format ; à reprendre du support.*

```tp
titre: Observer et interpréter la configuration IPv4 d'un poste
duree: 30 min
outil: Invite de commandes Windows (ou machine virtuelle fournie)
contexte: Vous relevez la configuration réseau de votre poste, puis vous la comparez à celle de votre voisin.
precaution: Ne modifiez pas la configuration réseau d'un poste de la salle sans l'accord du formateur.
repli: Sans accès à l'invite de commandes, utilisez la sortie illustrative du chapitre 4.
- Ouvrez l'invite de commandes et saisissez `ipconfig` (déclaratif)
- Relevez l'adresse IPv4 et le masque de votre poste (résultat)
- Quel préfixe correspond au masque 255.255.255.0 ? = /24 | 24 (réponse)
- Testez votre passerelle par défaut avec `ping` (résultat)
- Si une erreur apparaît, notez le message exact (facultatif)
- Votre voisin est-il dans le même réseau que vous ? Expliquez-le au formateur (retour)
critere: Les valeurs relevées sont cohérentes entre elles.
critere: Le préfixe est correct.
critere: Le résultat du ping est interprété, pas seulement recopié.
```
