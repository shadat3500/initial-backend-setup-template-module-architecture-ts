// src/constants/roles.ts
// User roles and their permissions.
// 'Common' is granted to every authenticated role -> use auth('Common').
export const roleRights = new Map<string, string[]>([
  ['Tenant', ['Common', 'Tenant']],
  ['Driver', ['Common', 'Driver']],
  ['Admin', ['Common', 'Admin']],
  ['Super_Admin', ['Common', 'Admin', 'Super_Admin']],
]);

export const Roles = ['Tenant', 'Driver', 'Admin', 'Super_Admin'];