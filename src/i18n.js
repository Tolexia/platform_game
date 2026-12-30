const TEXT = {
  en: {
    takeover: 'Take the ball', move: 'move', jump: 'jump', touchTakeover: 'Take the ball: press a button',
    levels: 'Levels', restart: 'Restart', sound: 'Sound', mute: 'Mute', left: 'Left', right: 'Right',
    newtonOn: 'Watch Newton', newtonOff: 'Hide Newton', next: 'Next level',
    hintNewton: 'Stuck? Press N to watch Newton', hintNewtonTouch: 'Stuck? Tap the apple to watch Newton',
    watching: 'Newton is showing the way. Move to race him.',
    challenger: 'CHALLENGER', newton: 'NEWTON', you: 'YOUR BEST',
    challenge: (n, t) => `Someone finished “${n}” in ${t}. Beat them.`,
    share: 'Challenge a friend', copied: 'Link copied: it carries your whole run', copyFailed: 'Copy this link:',
    badLink: 'This challenge link is broken or outdated',
    beatNewton: (d) => `${d} faster than Newton`, behindNewton: (d) => `Newton: ${d} faster`,
    beatRival: (d) => `Challenger beaten by ${d}`, behindRival: (d) => `Challenger: ${d} faster`,
    record: 'New best', close: 'Close', home: 'Title', classic: 'First edition, best times',
    done: 'Every level finished', total: 'Total of your best times', beaten: (n, all) => `${n} of ${all} faster than Newton`,
    credits: 'Made by Axel Croizé', source: 'Source', language: 'Français', again: 'Choose a level to improve',
    noscript: 'This game needs JavaScript.', time: 'Time', levelN: (n) => `Level ${n}`,
  },
  fr: {
    takeover: 'Prenez la boule', move: 'bouger', jump: 'sauter', touchTakeover: 'Prenez la boule : touchez un bouton',
    levels: 'Niveaux', restart: 'Recommencer', sound: 'Son', mute: 'Couper le son', left: 'Gauche', right: 'Droite',
    newtonOn: 'Regarder Newton', newtonOff: 'Masquer Newton', next: 'Niveau suivant',
    hintNewton: 'Bloqué ? N pour regarder Newton', hintNewtonTouch: 'Bloqué ? Touchez la pomme pour regarder Newton',
    watching: 'Newton montre le chemin. Bougez pour faire la course.',
    challenger: 'ADVERSAIRE', newton: 'NEWTON', you: 'VOTRE RECORD',
    challenge: (n, t) => `Quelqu’un a fini « ${n} » en ${t}. À vous de faire mieux.`,
    share: 'Défier un ami', copied: 'Lien copié : il contient toute votre partie', copyFailed: 'Copiez ce lien :',
    badLink: 'Ce lien de défi est abîmé ou périmé',
    beatNewton: (d) => `${d} de mieux que Newton`, behindNewton: (d) => `Newton : ${d} de mieux`,
    beatRival: (d) => `Adversaire battu de ${d}`, behindRival: (d) => `Adversaire : ${d} de mieux`,
    record: 'Nouveau record', close: 'Fermer', home: 'Accueil', classic: 'Première édition, meilleurs temps',
    done: 'Tous les niveaux terminés', total: 'Total de vos meilleurs temps', beaten: (n, all) => `${n} sur ${all} plus rapides que Newton`,
    credits: 'Créé par Axel Croizé', source: 'Code source', language: 'English', again: 'Choisissez un niveau à améliorer',
    time: 'Temps', levelN: (n) => `Niveau ${n}`,
  },
}

export const detect = () => ((navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en')
export const words = (lang) => TEXT[lang]
