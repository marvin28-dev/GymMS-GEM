// Localize generated copy on display. Keep the original title for routing,
// and preserve the text of announcements and staff-entered content.
const templates = {
  'Your GEM account is open again': ['Votre compte GEM est réactivé', /^.+$/, 'Tout le monde peut de nouveau utiliser GEM. Merci.'],
  'Payment Received': ['Paiement reçu', /^(.+) received from (.+)\.$/, '$1 reçus de $2.'],
  'New Member Joined': ['Nouvelle adhésion', /^(.+) has joined the gym\.$/, '$1 a rejoint la salle.'],
  'New Visitor Registered': ['Nouvelle visite', /^(.+) has been registered as a visitor\.$/, '$1 a été enregistré comme visiteur.'],
  'New Staff Account Set Up': ['Compte activé', /^(.+) chose a password.*$/, '$1 a choisi un mot de passe et s’est connecté pour la première fois.'],
  'New Staff Member Added': ['Nouveau membre du personnel', /^(.+) has been added as (.+)\.$/, (_, name, role) => name + ' a rejoint le personnel (' + (roles[role] || role) + ').'],
  'Staff Reactivated': ['Compte réactivé', /^(.+)'s account has been reactivated\.$/, 'Le compte de $1 a été réactivé.'],
  'Staff Deactivated': ['Compte désactivé', /^(.+)'s account has been deactivated( and their access code revoked)?\.$/, (_, name, code) => 'Le compte de ' + name + ' a été désactivé' + (code ? ' et son code d’accès révoqué.' : '.')],
  'Your Access Code Has Changed': ['Votre code d’accès a changé', /^.+$/, 'La direction vous a attribué un nouveau code à 4 chiffres. Consultez-le sur votre profil. L’ancien code est désactivé.'],
  'New client': ['Nouveau client', /^You now coach (.+)\. Set their goals.*$/, 'Vous accompagnez désormais $1. Définissez ses objectifs et relevez ses mesures initiales.'],
  'New Task Assigned': ['Nouvelle tâche', /^"(.+)" has been assigned to you(, due .+)?\.$/, 'La tâche « $1 » vous a été attribuée$2.'],
  'New Task for Your Team': ['Nouvelle tâche pour votre équipe', /^"(.+)" has been given to (.+?)(, due .+)?\.$/, (_, task, group, due) => 'Tâche « ' + task + ' » attribuée à ' + (roles[group] || group) + (due || '') + '.'],
  'Task Assigned': ['Tâche attribuée', /^You assigned "(.+)" to (.+)\.$/, 'Vous avez attribué « $1 » à $2.'],
  'Task Overdue': ['Tâche en retard', /^"(.+)" was due (.+) and is still open\.$/, '« $1 » était prévue pour le $2 et reste à terminer.'],
  'Task Due Today': ['Tâche à terminer aujourd’hui', /^"(.+)" is due today\.$/, '« $1 » est prévue pour aujourd’hui.'],
  'Task Completed': ['Tâche terminée', /^(.+) marked "(.+)" as done\.$/, '$1 a terminé « $2 ».'],
  'Invite Answered': ['Réponse à une invitation', /^(.+) (accepted|declined) "(.+)"\.$/, (_, name, answer, event) => name + (answer === 'accepted' ? ' a accepté ' : ' a refusé ') + '« ' + event + ' ».'],
  'You have been put on the calendar': ['Nouvel événement dans votre calendrier'],
  'New maintenance task': ['Nouvelle tâche de maintenance', /^A fault was reported on (.+)\. It has.*$/, 'Une panne a été signalée sur $1. Une tâche a été ajoutée pour la direction.'],
  'Finish your gym setup': ['Terminez la configuration de la salle', /^.+$/, 'Configurez vos forfaits, règles de paiement, catégories de dépenses et rôles du personnel dans les paramètres.'],
  'Complete your gym profile': ['Complétez le profil de la salle', /^.+$/, 'Ajoutez votre téléphone, votre e-mail, votre adresse et votre identité visuelle.'],
  'Staff Pay Issued': ['Paie émise', /^(.+)'s pay for (.+) was issued( automatically on their pay day)?: (.+)$/, 'Paie de $1 pour $2 émise$3, $4'],
  'Staff Pay Settled': ['Paie réglée', /^(.+)'s pay for (.+) has been marked as paid\.$/, 'La paie de $1 pour $2 a été marquée comme réglée.'],
  'Payday Approaching': ['Date de paie proche', /^(\d+) .+ due to be paid within the next (\d+) days for (.+)\.$/, 'Paies à verser sous $2 jours pour $3 ($1).'],
  'Payroll Overdue': ['Paie en retard', /^(\d+) .+ past their pay date for (.+)\.$/, 'Paies en retard pour $2 ($1).'],
  'Pay Not Issued': ['Paie non émise', /^(.+)'s pay for (.+) was not issued\. Deductions are (.+) more than the pay\..+$/, 'Paie de $1 pour $2 non émise. Les retenues dépassent la paie de $3. Réduisez ou supprimez une retenue puis émettez la paie depuis le profil.'],
  'Expense needs review': ['Dépense à vérifier', /^(.+) logged "(.+)" \((.+)\) at the desk\..+$/, '$1 a enregistré « $2 » ($3) à l’accueil. Vérifiez cette dépense pour la comptabiliser.'],
  'Expense reviewed': ['Dépense vérifiée', /^Your expense "(.+)" \((.+)\) was reviewed and added to the books\.$/, 'Votre dépense « $1 » ($2) a été vérifiée et comptabilisée.'],
  'Late Arrival': ['Arrivée tardive', /^(.+): Arrived (.+) late: clocked in at (.+) for a (.+) start\.$/, '$1 a pointé à $3 au lieu de $4, avec $2 de retard.'],
  'Left Early': ['Départ anticipé', /^(.+): Left (.+) early: clocked out at (.+), the shift ends at (.+)\.$/, '$1 a pointé à $3 au lieu de $4, avec $2 d’avance.'],
  'Time Card Needs Review': ['Pointage à vérifier', /^(.+)'s shift on (.+?) needs checking\./, 'Vérifiez le pointage de $1 du $2.'],
  'Approval needed': ['Approbation requise'],
  'Request approved': ['Demande approuvée', / was approved\./, ' — demande approuvée.'],
  'Request declined': ['Demande refusée', / was declined\./, ' — demande refusée.'],
};
const roles = { manager: 'responsable', general_manager: 'direction générale', front_desk: 'accueil', trainer: 'coach', other: 'autre', 'all managers': 'tous les responsables', 'all trainers': 'tous les coachs', 'the front desk': 'l’accueil', management: 'la direction' };
const months = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juil.', Aug: 'août', Sep: 'sept.', Sept: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };

export function noticeText(n, lang) {
  if (lang !== 'fr' || n.audience === 'all') return n;
  if (n.title?.startsWith('GEM support answered: ')) return { ...n, title: n.title.replace('GEM support answered: ', 'Réponse du support GEM — ') };
  if (n.audience === 'owner' && n.link === '/settings?section=billing') {
    const month = value => value.replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g, name => new Date(name + ' 1, 2020').toLocaleString('fr-FR', { month: 'long' }));
    return {
      title: month(n.title).replace('Your GEM bill for ', 'Facture GEM de ').replace(' is overdue', ' en retard').replace(' is due', ' à régler').replace('GEM received ', 'GEM a reçu '),
      body: month(n.body).replace('Due by ', 'À régler avant le ').replace(' to pay. See Settings, GEM billing.', ' à régler. Consultez la facturation GEM dans les paramètres.').replace(/^Thank you: your bill for (.+) is paid\.$/, 'Merci, votre facture de $1 est réglée.'),
    };
  }
  if (!Object.hasOwn(templates, n.title)) return n;
  const [title, pattern, translation] = templates[n.title];
  const body = (pattern ? n.body.replace(pattern, translation) : n.body)
    .replace(/, due (?=\d)/, ', à terminer le ')
    .replace(/(\d{1,2}) ([A-Z][a-z]{2,3})\b/g, (_, day, month) => day + ' ' + (months[month] || month))
    .replace(/\.\.$/, '.')
    .replace(' automatically on their pay day', ' automatiquement le jour de paie')
    .replace(/The shift ran (.+?) to (.+?)\./, 'Service de $1 à $2.')
    .replace(/Clock-in time was set by hand to (.+?)\./, 'Arrivée saisie manuellement à $1.')
    .replace(/Clock-out time was set by hand to (.+?)\./, 'Départ saisi manuellement à $1.')
    .replace('This whole card was entered by hand.', 'Ce pointage a été saisi manuellement.')
    .replace('Times were changed by hand:', 'Horaires modifiés manuellement —')
    .replace(/Worked on (\w+), a day off: clocked in at (.+?)\./, 'Arrivée à $2 un jour de repos.')
    .replace(/Clocked in at (.+?), after the (.+?) to (.+?) shift had ended\./, 'Arrivée à $1 après le service de $2 à $3.')
    .replace(/Checked in (.+?) early: (.+?) for a shift starting at (.+?)\./, 'Arrivée à $2 avec $1 d’avance sur l’horaire prévu de $3.')
    .replace(/Checked out (.+?) late: (.+?) for a shift ending at (.+?)\./, 'Départ à $2 avec $1 de retard sur l’horaire prévu de $3.')
    .replace('Review it on their profile under Time Log.', 'Consultez le relevé des heures sur son profil.')
    .replace(/Extend (.+)'s membership by (\d+) days/, 'Prolonger l’abonnement de $1 de $2 jours')
    .replace(/Freeze (.+)'s membership for (\d+) days/, 'Suspendre l’abonnement de $1 pendant $2 jours')
    .replace(/Unfreeze (.+)'s membership/, 'Réactiver l’abonnement de $1')
    .replace(/Cancel (.+)'s membership/, 'Résilier l’abonnement de $1')
    .replace(/Convert (.+) to a visitor/, 'Passer $1 au statut de visiteur')
    .replace('Reason given:', 'Motif indiqué —').replace('Reason:', 'Motif —').replace(' Note:', ' Remarque —');
  return { title, body };
}
