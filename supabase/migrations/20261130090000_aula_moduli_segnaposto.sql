-- Aula: moduli più specifici, come l'Aula di Skool (Dany, 30/11/2026: «nell'Aula devono essere più specifici»;
-- un modulo su come eseguire gli esercizi, uno sull'alimentazione, uno su come gestire gli allenamenti, un
-- modulo sulla costanza più verticale sulle esigenze dei clienti; «prepara dei placeholder, poi li riempio io
-- dalle impostazioni»).
--
-- * Toglie il «Modulo Mindset» generico, solo se è ancora la bozza vuota del seme.
-- * Aggiunge quattro moduli in BOZZA (il cliente non li vede) con le loro lezioni NON pubblicate: i titoli sono
--   scritti, il contenuto è «[Da scrivere: …]» e ogni video ha l'id di esempio XXXXXXXXXXX. Dany li riempie da
--   Impostazioni › Onboarding › Aula e pubblica quando sono pronti.
-- * Idempotente: un modulo con quel titolo non si ricrea, e le lezioni si aggiungono solo a un modulo che non ne ha.
-- * Nessun cambio di schema, nessuna policy.

delete from public.aula_moduli m
where m.titolo = 'Modulo Mindset'
  and m.stato = 'bozza'
  and not exists (select 1 from public.aula_lezioni l where l.modulo_id = m.id);

create temporary table aula_nuovi (titolo text, descrizione text, icona text, ordine int) on commit drop;
insert into aula_nuovi values
  ('Come eseguire gli esercizi',
   'La tecnica di ogni esercizio, passo per passo: cosa fare, cosa evitare e come renderlo più facile o più difficile.',
   'manubrio', 6),
  ('Alimentazione',
   'Le basi per mangiare in modo che funzioni davvero: come leggere il tuo piano, la spesa, i pasti fuori casa.',
   'forchetta', 7),
  ('Come gestire gli allenamenti',
   'Come organizzare la settimana, progredire senza farti male e cosa fare quando qualcosa va storto.',
   'mappa', 8),
  ('Costanza: come non mollare',
   'Quando la motivazione cala, dopo uno sgarro o una settimana storta: come restare dentro il percorso.',
   'fiamma', 9);

insert into public.aula_moduli (titolo, descrizione, icona, ordine, stato, durante_onboarding, created_by)
select n.titolo, n.descrizione, n.icona, n.ordine, 'bozza', false, null
from aula_nuovi n
where not exists (select 1 from public.aula_moduli m where m.titolo = n.titolo);

create temporary table aula_segnaposto (modulo text, ordine int, titolo text, corpo text) on commit drop;
insert into aula_segnaposto values
  -- Come eseguire gli esercizi
  ('Come eseguire gli esercizi', 1, 'Le regole di ogni ripetizione',
   '[Da scrivere: tempo di discesa e di salita, ampiezza del movimento, respirazione, niente rimbalzi.]'),
  ('Come eseguire gli esercizi', 2, 'Piegamenti',
   '[Da scrivere: posizione di partenza, cosa fare, errori comuni, come renderlo più facile o più difficile.]'),
  ('Come eseguire gli esercizi', 3, 'Australian pull up e trazioni',
   '[Da scrivere: presa, partenza, trazione, errori comuni, progressione dalla versione più facile alla più difficile.]'),
  ('Come eseguire gli esercizi', 4, 'Dip',
   '[Da scrivere: posizione, discesa, spinta, errori comuni, varianti.]'),
  ('Come eseguire gli esercizi', 5, 'Gambe: squat, affondi e ponte',
   '[Da scrivere: posizione dei piedi, profondità, ginocchia, errori comuni, varianti.]'),
  ('Come eseguire gli esercizi', 6, 'Core: plank, superman e le altre varianti',
   '[Da scrivere: posizione, quanto tenere, errori comuni, progressioni.]'),
  ('Come eseguire gli esercizi', 7, 'Gli errori che vedo più spesso',
   '[Da scrivere: i 5 errori più comuni nelle riprese dei clienti e come correggerli.]'),
  ('Come eseguire gli esercizi', 8, 'Come rendere un esercizio più facile o più difficile',
   '[Da scrivere: come cambiare leva, appoggi, tempo e ripetizioni senza cambiare esercizio.]'),
  -- Alimentazione
  ('Alimentazione', 1, 'Le basi: calorie, proteine e perché funziona',
   '[Da scrivere: cosa conta davvero, cosa no, in parole semplici.]'),
  ('Alimentazione', 2, 'Come leggere il tuo piano alimentare',
   '[Da scrivere: dove lo trovi su Coach Plus, come si legge, come usare le alternative.]'),
  ('Alimentazione', 3, 'La spesa e la preparazione dei pasti',
   '[Da scrivere: come fare la spesa della settimana, cosa preparare in anticipo.]'),
  ('Alimentazione', 4, 'Mangiare fuori, cene e occasioni',
   '[Da scrivere: come comportarti al ristorante, nei weekend e quando sgarri.]'),
  ('Alimentazione', 5, 'Fame, voglie e sazietà',
   '[Da scrivere: cosa fare quando hai fame fuori orario o voglia di dolci.]'),
  ('Alimentazione', 6, 'Acqua, sale e caffè',
   '[Da scrivere: quanto bere, cosa cambia con il caldo e con gli allenamenti.]'),
  -- Come gestire gli allenamenti
  ('Come gestire gli allenamenti', 1, 'Come si struttura la tua settimana',
   '[Da scrivere: quanti allenamenti, quali giorni, quanto durano, dove metterli nella tua giornata.]'),
  ('Come gestire gli allenamenti', 2, 'Riscaldamento e mobilità',
   '[Da scrivere: cosa fare prima di iniziare, quanto dura, quando saltarlo non è un problema.]'),
  ('Come gestire gli allenamenti', 3, 'Come progredire: ripetizioni e difficoltà',
   '[Da scrivere: quando aumentare ripetizioni, quando passare a una variante più difficile.]'),
  ('Come gestire gli allenamenti', 4, 'Quanto tirarti: lo sforzo giusto',
   '[Da scrivere: quante ripetizioni lasciare in canna, come capire se stai spingendo abbastanza.]'),
  ('Come gestire gli allenamenti', 5, 'Se salti un allenamento o una settimana',
   '[Da scrivere: cosa fare, cosa scrivere al coach, come ripartire senza recuperare di colpo.]'),
  ('Come gestire gli allenamenti', 6, 'Dolori, fastidi e quando fermarti',
   '[Da scrivere: differenza tra dolore muscolare e fastidio articolare, cosa fare e quando scrivere al coach.]'),
  ('Come gestire gli allenamenti', 7, 'Sonno, recupero e stress',
   '[Da scrivere: perché contano, quante ore, cosa fare nei periodi pesanti.]'),
  -- Costanza
  ('Costanza: come non mollare', 1, 'Quanto ci vuole davvero per vedere i risultati',
   '[Da scrivere: tempi realistici, come leggere i progressi oltre la bilancia.]'),
  ('Costanza: come non mollare', 2, 'Quando la motivazione cala',
   '[Da scrivere: cosa fare il giorno in cui non hai voglia, il minimo che conta.]'),
  ('Costanza: come non mollare', 3, 'Dopo uno sgarro o una settimana storta',
   '[Da scrivere: come ripartire dal pasto o dall''allenamento successivo, senza punirti.]'),
  ('Costanza: come non mollare', 4, 'Come costruire l''abitudine',
   '[Da scrivere: orari fissi, preparare le cose la sera prima, ridurre gli attriti.]'),
  ('Costanza: come non mollare', 5, 'Il confronto con gli altri e con te stesso',
   '[Da scrivere: smettere di confrontarti, misurare i tuoi progressi.]');

-- every lesson is a video with a placeholder id and the notes to write under it, not published
insert into public.aula_lezioni (modulo_id, titolo, ordine, tipo, corpo, youtube_id, obbligatoria, pubblicata)
select m.id, s.titolo, s.ordine, 'video', s.corpo, 'XXXXXXXXXXX', false, false
from aula_segnaposto s
join public.aula_moduli m on m.titolo = s.modulo
where m.stato = 'bozza'
  and not exists (select 1 from public.aula_lezioni l where l.modulo_id = m.id);
