import { Service, signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { DomainEvent } from '../models/domain';

/**
 * Puerto local de eventos. Más adelante Supabase Realtime puede publicar los mismos tipos
 * sin cambiar las pantallas: la interfaz solo observa el estado y este flujo.
 */
@Service()
export class DomainEvents {
  private readonly subject = new Subject<DomainEvent>();
  readonly stream$ = this.subject.asObservable();
  readonly latest = signal<DomainEvent | null>(null);

  publish(event: DomainEvent): void {
    this.latest.set(event);
    this.subject.next(event);
  }
}
