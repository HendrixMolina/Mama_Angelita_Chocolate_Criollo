import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  template: `
    <main class="auth-panel" id="contenido">
      <div class="auth-card panel">
        <h1>Acceso denegado</h1>
        <p>Tu rol de demostración no puede abrir esta sección.</p>
        <a class="btn btn-primary" routerLink="/">Volver al inicio</a>
      </div>
    </main>
  `,
})
export class ForbiddenPage {}

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <main class="auth-panel" id="contenido">
      <div class="auth-card panel">
        <h1>Página no encontrada</h1>
        <p>La dirección no corresponde a ninguna pantalla de Hendrix POS.</p>
        <a class="btn btn-primary" routerLink="/">Ir al inicio</a>
      </div>
    </main>
  `,
})
export class NotFoundPage {}
