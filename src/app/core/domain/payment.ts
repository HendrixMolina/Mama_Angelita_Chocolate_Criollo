import { PAYMENT_METHODS } from '../config/app-config';
import type { MoneyOrigin, PaymentMethod } from '../models/domain';

export function paymentLabel(method: PaymentMethod): string {
  return PAYMENT_METHODS.find((item) => item.id === method)?.label ?? method;
}

export function isKnownPayment(method: string): method is PaymentMethod {
  return PAYMENT_METHODS.some((item) => item.id === method);
}

export function isValidPaymentOrigin(method: PaymentMethod, origin: MoneyOrigin): boolean {
  if (method === 'cash' && origin === 'cash_register') {
    return true;
  }
  if (method === 'cash' && origin === 'owner_personal') {
    return true;
  }
  if (method === 'transfer' && origin === 'business_bank') {
    return true;
  }
  if (method === 'transfer' && origin === 'owner_personal') {
    return true;
  }
  return false;
}

export function paymentOriginHint(method: PaymentMethod, origin: MoneyOrigin): string | null {
  if (isValidPaymentOrigin(method, origin)) {
    return null;
  }
  if (method === 'cash' && origin === 'business_bank') {
    return 'El efectivo no sale de la cuenta bancaria. Elige caja del negocio o dinero personal.';
  }
  return 'Una transferencia no sale de la caja física. Elige la cuenta bancaria o el dinero personal.';
}
