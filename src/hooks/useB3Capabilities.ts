import { useEffect, useState } from 'react';
import { B3_DISABLED, getB3Capabilities, type B3Capabilities } from '../services/b3IntegrationService';

export function useB3Capabilities(open: boolean): B3Capabilities {
  const [capabilities, setCapabilities] = useState<B3Capabilities>(B3_DISABLED);
  useEffect(() => {
    setCapabilities(B3_DISABLED);
    if (!open) return;
    const controller = new AbortController();
    void getB3Capabilities(controller.signal).then((result) => {
      if (!controller.signal.aborted) setCapabilities(result);
    });
    return () => controller.abort();
  }, [open]);
  return open ? capabilities : B3_DISABLED;
}
