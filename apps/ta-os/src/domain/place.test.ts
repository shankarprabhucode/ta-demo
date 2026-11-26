import { beforeEach, describe, expect, it } from 'vitest';
import { placeKey, readPlace, writePlace } from './place';

/** In-memory Storage: domain tests run without a DOM. */
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

let storage: Storage;

describe('place', () => {
  beforeEach(() => (storage = memoryStorage()));

  it('keys by the launch link, whatever the order of its parameters', () => {
    expect(placeKey({ reqId: 'a', page: 'market' })).toBe(placeKey({ page: 'market', reqId: 'a' }));
    expect(placeKey({ reqId: 'a' })).not.toBe(placeKey({ reqId: 'b' }));
  });

  it('gives back the place saved under the same link, and nothing for another link', () => {
    const key = placeKey({ reqId: 'a' });
    writePlace(storage, key, { reqId: 'b', page: 'queues', section: 'requisitions', applicationId: 'c', scorecardId: null });
    expect(readPlace(storage, key)).toEqual({ reqId: 'b', page: 'queues', section: 'requisitions', settings: null, applicationId: 'c', scorecardId: null });
    expect(readPlace(storage, placeKey({}))).toBeNull();
  });

  it('ignores a broken entry and works without storage', () => {
    storage.setItem(placeKey({}), '{not json');
    expect(readPlace(storage, placeKey({}))).toBeNull();
    expect(readPlace(undefined, placeKey({}))).toBeNull();
    expect(() => writePlace(undefined, placeKey({}), { reqId: null, page: null, applicationId: null })).not.toThrow();
  });
});
