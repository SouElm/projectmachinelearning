/** Appel asynchrone avec état de chargement, erreur et « Réessayer ». Ignore les réponses périmées. */
import { useCallback, useEffect, useRef, useState } from 'react';

import { messageErreur } from '../api/erreurs';

export function useRequete<T>(appel: (() => Promise<T>) | null, dependances: unknown[]) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(false);
  const numero = useRef(0);

  const lancer = useCallback(async () => {
    if (!appel) return;
    const n = ++numero.current;
    setChargement(true);
    setErreur(null);
    try {
      const r = await appel();
      if (n === numero.current) setDonnees(r);
    } catch (e) {
      if (n === numero.current) setErreur(messageErreur(e));
    } finally {
      if (n === numero.current) setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependances);

  useEffect(() => {
    lancer();
  }, [lancer]);

  return { donnees, erreur, chargement, recharger: lancer };
}
