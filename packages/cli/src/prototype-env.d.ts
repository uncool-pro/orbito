// The module `prototype.ts` makes for the exported prototype's app (`planModule`): the planned screens and the tables.
declare module 'virtual:orbito/prototype' {
  import type { ComponentType } from 'react';

  import type { PrototypeFrame } from './prototype.ts';

  export const components: ComponentType[];
  export const screens: { id: string; frame: PrototypeFrame; back?: string }[];
  export const to: Record<string, number>;
  export const from: Record<number, Record<string, number>>;
}
