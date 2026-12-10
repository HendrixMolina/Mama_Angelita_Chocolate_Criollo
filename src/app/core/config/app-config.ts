import type { PaymentMethod } from '../models/domain';

export const APP_NAME = 'Hendrix POS';

export const REGION = {
  locale: 'es-EC',
  currency: 'USD',
  timeZone: 'America/Guayaquil',
  country: 'Ecuador',
} as const;

/** La autenticación de esta fase es demostrativa. No debe tratarse como seguridad real. */
export const DEMO_MODE = true;

export const STORAGE_KEYS = {
  state: 'hendrix-pos.demo.state.v1',
  sessionLocal: 'hendrix-pos.demo.session.v1',
  sessionTab: 'hendrix-pos.demo.session.tab.v1',
} as const;

export const DEMO_CHANNEL = 'hendrix-pos-demo';

export const STORAGE_CAPACITY_BYTES = 500 * 1024 * 1024;

export const PAYMENT_METHODS: readonly {
  id: PaymentMethod;
  label: string;
  affectsDrawer: boolean;
}[] = [
  { id: 'cash', label: 'Efectivo', affectsDrawer: true },
  { id: 'transfer', label: 'Transferencia bancaria', affectsDrawer: false },
];

export const MONEY_ORIGIN_LABELS = {
  cash_register: 'Caja del negocio',
  business_bank: 'Cuenta bancaria del negocio',
  owner_personal: 'Dinero personal del propietario',
} as const;

export const PAGE_SIZE = 8;

/**
 * Cuentas ficticias para recorrer la demostración.
 * No son credenciales reales ni deben usarse fuera de este modo.
 */
export const DEMO_ACCOUNTS = [
  {
    id: 'usr_admin',
    firstName: 'Andrés',
    lastName: 'Hendrix',
    email: 'admin@hendrix.demo',
    password: 'AdminDemo123!',
    role: 'admin',
  },
  {
    id: 'usr_maria',
    firstName: 'María',
    lastName: 'Hendrix',
    email: 'maria@hendrix.demo',
    password: 'MariaDemo123!',
    role: 'admin',
  },
  {
    id: 'usr_carlos',
    firstName: 'Carlos',
    lastName: 'Mendoza',
    email: 'vendedor@hendrix.demo',
    password: 'VendedorDemo123!',
    role: 'seller',
  },
  {
    id: 'usr_ana',
    firstName: 'Ana',
    lastName: 'Salazar',
    email: 'ana@hendrix.demo',
    password: 'AnaDemo123!',
    role: 'seller',
  },
] as const;
