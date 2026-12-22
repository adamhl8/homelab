import type { printers } from "tsinfra/integrations/printers"

type Printers = Parameters<typeof printers>[1]

/** The macbook's printers, keyed by their CUPS queue name. */
export const PRINTERS = {
  Canon_TS6400_series: {
    uri: "dnssd://Canon%20TS6400%20series._ipps._tcp.local./?uuid=00000000-0000-1000-8000-0018d310e9c4",
    description: "Canon TS6420a",
  },
} as const satisfies Printers
