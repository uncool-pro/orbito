import { describe, expect, it } from 'vitest';

import { dsComponentOf, typeName } from '../src/ds/componentOf';
import type { FiberLike } from '../src/ds/componentOf';

// a chain of fibers as React keeps it, innermost first: host elements by tag, components by their function
const chain = (...links: { type: unknown; props?: unknown; node?: unknown }[]): FiberLike => {
  let parent: FiberLike | null = null;

  for (const l of [...links].reverse())
    parent = { type: l.type, memoizedProps: l.props ?? {}, stateNode: l.node ?? null, return: parent };

  return parent as FiberLike;
};
const fn = (name: string) => {
  const f = () => null;

  Object.defineProperty(f, 'name', { value: name });

  return f;
};
const levels = new Map([
  ['Button', 'atoms'],
  ['Icon', 'atoms'],
  ['ListItem', 'molecules'],
  ['Card', 'molecules'],
  ['PhoneScreen', 'templates'],
]);

describe('which design-system component an element belongs to', () => {
  it('names the nearest component of the system, with the variant the screen passes', () => {
    const start = chain(
      { type: 'span' },
      { type: 'button' },
      { type: fn('Button'), props: { variant: 'secondary', children: 'Next' } },
      { type: fn('PlantList') },
    );

    expect(dsComponentOf(start, levels)).toEqual({ name: 'Button', variant: 'secondary', inside: [] });
  });

  it('gives the name alone when the variant is taken by default, and the components it sits in, nearest first', () => {
    const start = chain(
      { type: 'svg' },
      { type: fn('Icon'), props: { name: 'droplet' } },
      { type: 'button' },
      { type: fn('Button'), props: { children: 'Water' } },
      { type: fn('ListItem') },
      { type: 'div' },
      { type: fn('Card') },
      { type: fn('PhoneScreen') },
    );

    expect(dsComponentOf(start, levels)).toEqual({ name: 'Icon', inside: ['Button', 'ListItem', 'Card'] });
  });

  it('says none when the element is in no component of the system; a template around it does not count', () => {
    const start = chain({ type: 'button' }, { type: fn('PlantList') }, { type: fn('PhoneScreen') });

    expect(dsComponentOf(start, levels)).toBeNull();
    expect(dsComponentOf(null, levels)).toBeNull();
  });

  it('stops at the element that holds the screen: the viewer’s own components around it are never the project’s', () => {
    const holder = {};
    const start = chain(
      { type: 'button' },
      { type: fn('PlantList') },
      { type: 'div', node: holder },
      { type: fn('Card') }, // a component of the viewer that happens to share a name
    );

    expect(dsComponentOf(start, levels, holder)).toBeNull();
    expect(dsComponentOf(start, levels)?.name).toBe('Card');
  });

  it('knows components through memo and forwardRef, and their display names, counting one component once', () => {
    const inner = fn('ButtonImpl');
    const forward = { $$typeof: Symbol.for('react.forward_ref'), render: fn('Button') };
    const memo = { $$typeof: Symbol.for('react.memo'), type: forward };
    const props = { variant: 'ghost' };

    expect(typeName(memo)).toBe('Button');
    expect(typeName(Object.assign(inner, { displayName: 'Button' }))).toBe('Button');
    expect(typeName(undefined)).toBeUndefined();
    // memo(forwardRef(…)) is two fibers with the same props
    const start = chain({ type: 'button' }, { type: forward, props }, { type: memo, props }, { type: fn('ListItem') });

    expect(dsComponentOf(start, levels)).toEqual({ name: 'Button', variant: 'ghost', inside: ['ListItem'] });
  });
});
