import { Service, inject, signal } from '@angular/core';
import { createSeedState } from '../../data/mocks/seed';
import type { AppState, DomainEvent } from '../models/domain';
import { DemoPersistence } from './demo-persistence.service';
import { DomainEvents } from './domain-events.service';

@Service()
export class PosStore {
  private readonly persistence = inject(DemoPersistence);
  private readonly events = inject(DomainEvents);
  private readonly loaded = this.persistence.load();
  readonly state = signal<AppState>(this.loaded.state);
  readonly reseeded = signal(this.loaded.reseeded);

  constructor() {
    this.persistence.watchState((next) => {
      if (JSON.stringify(next) !== JSON.stringify(this.state())) {
        this.state.set(next);
      }
    });
  }

  commit(next: AppState, domainEvents: DomainEvent[]): void {
    this.state.set(next);
    this.persistence.save(next);
    for (const event of domainEvents) {
      this.events.publish(event);
    }
  }

  reset(): AppState {
    const next = createSeedState();
    this.commit(next, []);
    return next;
  }
}
