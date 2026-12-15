import { describe, expect, it } from 'vitest';
import { fullVersion } from '../datamine/lib/wago.ts';
import { currentBuild } from './data.ts';

const v = (...versions: string[]) => versions.map((version) => ({ version }));

describe('client builds', () => {
  const forever = v('1.60.1.71346', '1.60.1.71427', '1.60.2.72000');

  it('finds the full version of a build number, or follows the newest one', () => {
    expect(fullVersion(forever, 71427)).toBe('1.60.1.71427');
    expect(fullVersion(forever, 72000)).toBe('1.60.2.72000');
    expect(fullVersion(forever, 72100)).toBe('1.60.2.72100');
  });

  it('stays on the newest build that has hotfixes from the client', () => {
    expect(currentBuild(forever, [{ build: '1.60.1.71346' }, { build: '1.60.1.71427' }])).toBe('1.60.1.71427');
    expect(currentBuild(forever, [{ build: '1.60.2.72000' }, { build: '1.60.1.71427' }])).toBe('1.60.2.72000');
    expect(currentBuild(forever, [])).toBe('1.60.2.72000');
  });
});
