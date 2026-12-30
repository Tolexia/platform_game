# Platform Game : proposition d'amélioration pour le portfolio

Écrite le 30 décembre 2026, après lecture du code et une partie complète sur la version d'origine (`819fd56`).

## Constats

Critère : un recruteur, un client ou une agence ouvre le lien et décide en deux minutes.

| # | Constat | Preuve |
|---|---|---|
| C1 | **La première image est une page blanche** : un point bleu de 10 px, un rectangle rouge, une phrase en Arial. Ni titre, ni identité. | captures |
| C2 | **La bonne idée arrive trop tard.** Les portails sont au niveau 6, la gravité inversée au niveau 11. Un visiteur de deux minutes ne la voit pas. | niveaux joués |
| C3 | **La vitesse dépend de l'écran** : 155 px/s à 30 images par seconde, 328 à 60, 231 à 75, 366 à 144. Un temps enregistré sur un poste ne vaut rien sur un autre. | code d'origine exécuté hors navigateur, 1536 × 730 |
| C4 | **Aucun enjeu.** Rien ne fait perdre, on contourne la plupart des plateformes. Le chemin le plus court prend 1,3 à 5,5 s par niveau, environ 50 s pour les quinze. | solveur sur le code d'origine |
| C5 | **La gravité inversée est peu exploitée** : elle pousse vers le haut à demi-force, rien ne montre où elle agit, et le double saut permet de s'en passer. Les portails ne font que déplacer. | niveaux 11 à 14 |
| C6 | **Le téléphone est fragile.** Chaque `resize` recharge la page : 31 chargements en 3 s sous émulation. Les niveaux sont écrasés dans la fenêtre, donc différents sur chaque appareil. | Chrome, 390 × 844 |
| C7 | **Le saut est sec** : hauteur unique, pas de tolérance au bord. Maintenir la flèche consomme le double saut par répétition du clavier. | code |
| C8 | Aucun son, `console.log` à chaque image, écriture disque dix fois par seconde, un clic sur ↻ efface la partie sans prévenir. | code |

À garder : la boule bleue, le noir et blanc, le cyan des portails, le rouge de la sortie, l'orange des inverseurs, le chronomètre, un niveau par écran, et la phrase du niveau 11, « Newton's worst nightmare ».

## Ce que je change, par ordre de valeur

1. **Un titre et une identité : _Newton's Worst Nightmare_.** La phrase d'Axel devient le nom. Le noir et blanc d'origine devient une affiche suisse : aplats, grands chiffres, cinq couleurs. **Là où la gravité s'inverse, l'affiche passe en négatif** : papier noir, plateformes blanches. La règle du jeu se voit sans texte.
2. **L'accueil est un niveau.** Les lettres du titre sont des plateformes, « NIGHTMARE » est à l'envers dans une zone en négatif. On joue dès la première seconde, sans clic, et la mécanique phare se voit tout de suite.
3. **Une physique unique et déterministe**, à pas fixe de 1/120 s dans un monde de 32 × 18 cases : même saut sur tous les écrans. Saut modulable, tolérance au bord, saut mis en mémoire, correction d'angle.
4. **Deux mécaniques qui se combinent.** Dans une zone inversée, on tombe au plafond et on y court. Les portails sont posés sur les murs, sols et plafonds et **conservent l'élan** : tomber dans l'un, c'est être projeté par l'autre.
5. **Quinze niveaux refaits** en quatre actes (saut, portails, gravité, les deux), avec du vide et des pointes, et un nouvel essai immédiat.
6. **La course contre Newton.** Un solveur trouve une solution à chaque niveau ; elle est rejouée comme fantôme. Le joueur voit son temps, celui de Newton et le fantôme de son record. Un lien partageable contient la partie : « bats mon fantôme », sans serveur.
7. **Téléphone** : commandes au pouce, caméra qui suit en portrait, aucun rechargement.
8. **Son** synthétisé, coupé d'un clic. **Français et anglais.**
9. **Scores conservés** : l'ancien tableau reste lisible sous « Édition d'origine ». Les nouveaux temps ont leurs propres clés, car les niveaux et la vitesse changent.

Toujours sans dépendance ni outil de build : la racine de `main` reste publiable telle quelle. SweetAlert disparaît.

## Ce que j'écarte

- **Éditeur de niveaux** : Metroidvania builder le montre déjà.
- **Classement en ligne** : un serveur et de la triche à gérer ; le lien partageable suffit.
- **Moteur, TypeScript, bundler** : le visiteur ne les voit pas, et la publication deviendrait plus compliquée.
- **Musique, monde qui défile, ennemis** : ils diluent la mécanique.

## Comment prouver que c'est mieux

- `npm test` rejoue une solution enregistrée de chaque niveau, et vérifie que les niveaux à portails ou à zones sont **impossibles** sans leur mécanique.
- Test de la physique : mêmes entrées, même trajectoire à 30, 60, 75, 120 et 144 images par seconde.
- Captures avant et après aux mêmes tailles, bureau et téléphone.
- Coût d'une image mesuré en alternance sur les deux versions, processeur ralenti × 4 compris.
- Tous les niveaux terminés dans Chrome, au clavier et au tactile émulé, sans erreur console.

## Relecture par Fable et arbitrages

Verdict de Fable : constats justes, mais un plan trop large, qui durcit le jeu sans garantir que le visiteur voie le point fort. Fable corrige aussi C2 (la mécanique passe inaperçue plutôt qu'elle n'arrive tard) et C5 (l'original est un ascenseur ; la vraie inversion est une mécanique nouvelle).

**Retenu**

- **L'accueil se joue seul et se reprend en plein vol.** Newton saute, prend le portail et court au plafond ; à la première touche, la boule est au visiteur.
- **Un filet** : tous les niveaux ouverts, Newton montre le chemin avec N, un conseil après trois chutes.
- **12 niveaux au lieu de 15**, la gravité inversée dès le troisième.
- **Double saut supprimé** : il contournait les deux mécaniques.
- Un seul fantôme à la fois. Paires de portails distinguées par la couleur et le nombre de points.
- Deux palettes au lieu d'un mélange `difference` ; zones fixes, donc aucun flash.
- « Impossible sans la mécanique » prouvé par un majorant de ce que la boule peut atteindre, et non par l'échec d'une recherche.
- Ancien tableau masqué s'il est vide ; balises Open Graph.

**Rejeté**

- **Portrait ajusté à la largeur** : la boule ferait 10 px. Le niveau s'affiche en entier, puis la vue s'approche au premier mouvement ; une flèche rouge indique la porte.
- **Positions entières** : `+ − × ÷` sont définis au bit près par la norme. Un test interdit les autres fonctions dans la simulation.
- **Supprimer le lien de défi et le fantôme du record** : ils réutilisent la relecture de Newton, pour quelques lignes.

## Résultat

| | Avant | Après |
|---|---|---|
| Vitesse à 30 / 60 / 144 images par seconde | 155 / 328 / 366 px/s | identique (testé de 30 à 240) |
| Première gravité inversée à l'écran | niveau 11 | 3,5 s après l'ouverture, sans rien toucher |
| Cadence 1440 × 900, médiane / p95 | 17,7 / 18,3 ms | 17,7 / 18,3 ms |
| Cadence 390 × 844, processeur ralenti × 4 | 17,7 / 18,3 ms (densité 1) | 17,7 / 18,4 ms (densité 2) |
| Calcul par image, mêmes conditions | 0,1 et 0,4 ms | 0,3 et 1,8 ms |
| Rechargements en 3 s sous émulation mobile | 31 | 0 |
| Tests | aucun | 58 |

Mesures du 30 décembre 2026, en alternance, même poste, onglet en arrière-plan avec capture d'écran active (d'où 17,7 ms au lieu de 16,7). Le temps de calcul n'inclut pas le travail de la carte graphique. En forçant une relecture de pixels à chaque image, la nouvelle version coûte plus cher (20 ms contre 2) : ce cas n'existe pas en jeu.

Bureau, avant puis après :

![Avant](images/before-levels.webp)
![Après](images/after-levels.webp)

Téléphone, avant puis après :

![Avant](images/before-phone.webp)
![Après](images/after-phone.webp)

**Scores** : les clés de la première édition (`game_scores`, `pb`, `countLvls`, `current_level`, `timer`) ne sont jamais modifiées. Le menu affiche ces temps à part ; ils ne sont pas comparables, puisque les niveaux et la vitesse ont changé.

**Non vérifié** : un vrai téléphone, Safari et Firefox, le son à l'oreille, et la difficulté pour un joueur humain. Les niveaux ont été finis par un robot qui envoie des événements clavier et tactiles.
