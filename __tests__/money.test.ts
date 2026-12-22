import { formatMoney, round2, toCents } from '../utils/money';

describe('money helpers', () => {
  it('compares exactly in cents despite float error', () => {
    expect(0.1 + 0.2 === 0.3).toBe(false); // the problem we are avoiding
    expect(toCents(0.1 + 0.2)).toBe(toCents(0.3));
  });

  it('rounds to 2 decimals', () => {
    expect(round2(49.504)).toBe(49.5);
    expect(round2(1.005 + 0.0001)).toBe(1.01);
  });

  it('formats whole amounts without decimals and with separators', () => {
    expect(formatMoney(0)).toBe('Rs 0');
    expect(formatMoney(6000)).toBe('Rs 6,000');
    expect(formatMoney(1234567)).toBe('Rs 1,234,567');
  });

  it('shows paisa when there are some (49.50 is not shown as 50)', () => {
    expect(formatMoney(49.5)).toBe('Rs 49.50');
    expect(formatMoney(1234567.891)).toBe('Rs 1,234,567.89');
    expect(formatMoney(0.05)).toBe('Rs 0.05');
  });

  it('formats negatives', () => {
    expect(formatMoney(-150)).toBe('Rs -150');
    expect(formatMoney(-1500.5)).toBe('Rs -1,500.50');
  });

  it('never prints NaN', () => {
    expect(formatMoney(NaN)).toBe('Rs 0');
  });
});
