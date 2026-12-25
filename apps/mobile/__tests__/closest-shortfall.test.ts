import { closestShortfall } from '../src/shared/components/UpgradeDetails';

const HAVE = { food: 100, wood: 100, stone: 100, iron: 0, gold: 0 };

describe('closestShortfall', () => {
  it('takes the smallest sum of what is lacking, not the smallest cost', () => {
    const options = [
      { id: 'spread', nameKey: 'spread', cost: { food: 140, wood: 140, stone: 140 } },
      { id: 'cheap', nameKey: 'cheap', cost: { iron: 110 } },
      { id: 'dear', nameKey: 'dear', cost: { food: 100, wood: 190, iron: 10 } },
    ];
    expect(closestShortfall(options, HAVE)).toEqual({
      id: 'dear',
      nameKey: 'dear',
      missing: { wood: 90, iron: 10 },
    });
  });

  it('keeps the first of a tie', () => {
    const options = [
      { id: 'first', nameKey: 'first', cost: { wood: 150 } },
      { id: 'second', nameKey: 'second', cost: { food: 125, stone: 125 } },
    ];
    expect(closestShortfall(options, HAVE)?.nameKey).toBe('first');
    expect(closestShortfall([...options].reverse(), HAVE)?.nameKey).toBe('second');
  });

  it('leaves out what is already covered', () => {
    expect(closestShortfall([{ id: 'covered', nameKey: 'covered', cost: { wood: 100 } }], HAVE)).toBeNull();
    expect(closestShortfall([], HAVE)).toBeNull();
  });
});
