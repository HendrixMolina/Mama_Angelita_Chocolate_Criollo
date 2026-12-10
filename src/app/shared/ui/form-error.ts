import type { AbstractControl } from '@angular/forms';

export function fieldError(control: AbstractControl | null, submitted: boolean, labels: Record<string, string>): string | null {
  if (!control || (!submitted && !control.touched) || !control.errors) {
    return null;
  }
  const key = Object.keys(control.errors)[0];
  return key ? (labels[key] ?? 'Revisa este campo.') : null;
}
