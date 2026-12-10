import type { AccountStatus, AppState, IdFn, Role, User, UserPreferences } from '../models/domain';
import { activeAdminCount, domainEvent, isActiveAdmin, pushAudit } from './state';
import { err, ok, type Mutation, type Result } from './result';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface UserInput {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: AccountStatus;
  actorId: string;
  nowIso: string;
}

export interface PasswordChange {
  userId: string;
  currentPassword: string;
  nextPassword: string;
  nowIso: string;
}

export function isValidEmail(email: string): boolean {
  return EMAIL.test(email.trim());
}

export function isAcceptablePassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function createUser(
  state: AppState,
  input: UserInput,
  temporaryPassword: string,
  ids: IdFn,
): Result<Mutation<{ user: User; temporaryPassword: string }>> {
  if (!isActiveAdmin(state, input.actorId)) {
    return err('Solo un administrador puede crear usuarios.');
  }
  const problem = validateUser(state, input);
  if (problem) {
    return err(problem);
  }
  if (!isAcceptablePassword(temporaryPassword)) {
    return err('La contraseña temporal de demostración no cumple el mínimo.');
  }
  const user: User = {
    id: ids('usr'),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    status: input.status,
    createdAt: input.nowIso,
    lastAccessAt: null,
    preferences: { sidebarCollapsed: false, showStockAlerts: true },
  };
  let next: AppState = {
    ...state,
    users: [...state.users, user],
    demoSecrets: [...state.demoSecrets, { userId: user.id, password: temporaryPassword }],
  };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: input.nowIso,
    userId: input.actorId,
    message: `Usuario creado: ${user.email}`,
    entityId: user.id,
  });
  return ok({
    state: next,
    data: { user, temporaryPassword },
    events: [domainEvent('user.updated', input.nowIso, { userId: user.id, action: 'created' })],
  });
}

export function updateUser(
  state: AppState,
  userId: string,
  input: UserInput,
  ids: IdFn,
): Result<Mutation<User>> {
  if (!isActiveAdmin(state, input.actorId)) {
    return err('Solo un administrador puede editar usuarios.');
  }
  const current = state.users.find((user) => user.id === userId);
  if (!current) {
    return err('No se encontró el usuario.');
  }
  const problem = validateUser(state, input, userId);
  if (problem) {
    return err(problem);
  }
  if (wouldRemoveLastAdmin(state, current, input.role, input.status)) {
    return err('Debe permanecer al menos un administrador activo.');
  }
  const user: User = {
    ...current,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    status: input.status,
  };
  let next: AppState = { ...state, users: state.users.map((item) => (item.id === userId ? user : item)) };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: input.nowIso,
    userId: input.actorId,
    message: `Usuario actualizado: ${user.email}`,
    entityId: user.id,
  });
  return ok({
    state: next,
    data: user,
    events: [domainEvent('user.updated', input.nowIso, { userId, action: 'updated' })],
  });
}

export function setUserStatus(
  state: AppState,
  userId: string,
  status: AccountStatus,
  actorId: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<User>> {
  const current = state.users.find((user) => user.id === userId);
  if (!current) {
    return err('No se encontró el usuario.');
  }
  return updateUser(
    state,
    userId,
    {
      firstName: current.firstName,
      lastName: current.lastName,
      email: current.email,
      role: current.role,
      status,
      actorId,
      nowIso,
    },
    ids,
  );
}

export function changePassword(state: AppState, input: PasswordChange, ids: IdFn): Result<Mutation<User>> {
  const user = state.users.find((item) => item.id === input.userId);
  if (!user || user.status !== 'active') {
    return err('No se puede cambiar la contraseña de esta cuenta.');
  }
  const secret = state.demoSecrets.find((item) => item.userId === user.id);
  if (!secret || secret.password !== input.currentPassword) {
    return err('La contraseña actual no coincide.');
  }
  if (!isAcceptablePassword(input.nextPassword)) {
    return err('La nueva contraseña debe tener al menos 8 caracteres, una letra y un número.');
  }
  if (input.nextPassword === input.currentPassword) {
    return err('Elige una contraseña distinta a la actual.');
  }
  let next: AppState = {
    ...state,
    demoSecrets: state.demoSecrets.map((item) =>
      item.userId === user.id ? { ...item, password: input.nextPassword } : item,
    ),
  };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: input.nowIso,
    userId: user.id,
    message: 'Contraseña de demostración actualizada',
    entityId: user.id,
  });
  return ok({
    state: next,
    data: user,
    events: [domainEvent('user.updated', input.nowIso, { userId: user.id, action: 'password' })],
  });
}

export function resetDemoPassword(
  state: AppState,
  userId: string,
  actorId: string,
  temporaryPassword: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<{ user: User; temporaryPassword: string }>> {
  if (!isActiveAdmin(state, actorId)) {
    return err('Solo un administrador puede restablecer una contraseña de demostración.');
  }
  const user = state.users.find((item) => item.id === userId);
  if (!user) {
    return err('No se encontró el usuario.');
  }
  if (!isAcceptablePassword(temporaryPassword)) {
    return err('No se pudo generar una contraseña temporal.');
  }
  let next: AppState = {
    ...state,
    demoSecrets: state.demoSecrets.some((item) => item.userId === userId)
      ? state.demoSecrets.map((item) => (item.userId === userId ? { ...item, password: temporaryPassword } : item))
      : [...state.demoSecrets, { userId, password: temporaryPassword }],
  };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: nowIso,
    userId: actorId,
    message: `Contraseña de demostración restablecida para ${user.email}`,
    entityId: userId,
  });
  return ok({
    state: next,
    data: { user, temporaryPassword },
    events: [domainEvent('user.updated', nowIso, { userId, action: 'reset' })],
  });
}

export function updatePreferences(
  state: AppState,
  userId: string,
  preferences: UserPreferences,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<User>> {
  const current = state.users.find((user) => user.id === userId);
  if (!current) {
    return err('No se encontró el usuario.');
  }
  const user: User = { ...current, preferences };
  let next: AppState = { ...state, users: state.users.map((item) => (item.id === userId ? user : item)) };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: nowIso,
    userId,
    message: 'Preferencias actualizadas',
    entityId: userId,
  });
  return ok({
    state: next,
    data: user,
    events: [domainEvent('user.updated', nowIso, { userId, action: 'preferences' })],
  });
}

export function touchLastAccess(state: AppState, userId: string, nowIso: string): AppState {
  return {
    ...state,
    users: state.users.map((user) => (user.id === userId ? { ...user, lastAccessAt: nowIso } : user)),
  };
}

export function recoverDemoPassword(
  state: AppState,
  email: string,
  temporaryPassword: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<{ email: string; temporaryPassword: string }>> {
  const user = state.users.find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
  if (!user) {
    return err('No encontramos ese correo entre los usuarios de demostración.');
  }
  if (user.status !== 'active') {
    return err('Esa cuenta está desactivada. Un administrador debe activarla.');
  }
  if (!isAcceptablePassword(temporaryPassword)) {
    return err('No se pudo generar una contraseña temporal.');
  }
  let next: AppState = {
    ...state,
    demoSecrets: state.demoSecrets.some((item) => item.userId === user.id)
      ? state.demoSecrets.map((item) => (item.userId === user.id ? { ...item, password: temporaryPassword } : item))
      : [...state.demoSecrets, { userId: user.id, password: temporaryPassword }],
  };
  next = pushAudit(next, ids, {
    type: 'user.updated',
    at: nowIso,
    userId: user.id,
    message: `Recuperación simulada para ${user.email}`,
    entityId: user.id,
  });
  return ok({
    state: next,
    data: { email: user.email, temporaryPassword },
    events: [domainEvent('user.updated', nowIso, { userId: user.id, action: 'recovery' })],
  });
}

function validateUser(state: AppState, input: UserInput, ignoreId?: string): string | null {
  if (input.firstName.trim().length < 2 || input.lastName.trim().length < 2) {
    return 'Escribe nombres y apellidos.';
  }
  if (!isValidEmail(input.email)) {
    return 'El correo electrónico no es válido.';
  }
  const email = input.email.trim().toLowerCase();
  if (state.users.some((user) => user.email.toLowerCase() === email && user.id !== ignoreId)) {
    return 'Ese correo ya está registrado.';
  }
  if (input.role !== 'admin' && input.role !== 'seller') {
    return 'Selecciona un rol válido.';
  }
  if (input.status !== 'active' && input.status !== 'inactive') {
    return 'Selecciona un estado válido.';
  }
  return null;
}

function wouldRemoveLastAdmin(
  state: AppState,
  current: User,
  nextRole: Role,
  nextStatus: AccountStatus,
): boolean {
  const isLast = current.role === 'admin' && current.status === 'active' && activeAdminCount(state) <= 1;
  const staysAdmin = nextRole === 'admin' && nextStatus === 'active';
  return isLast && !staysAdmin;
}
