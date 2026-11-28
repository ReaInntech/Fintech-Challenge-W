import {
  andThen,
  andThenAsync,
  combineResults,
  err,
  isErr,
  isOk,
  map,
  mapErr,
  match,
  ok,
} from './result';

describe('ROP Result helpers', () => {
  it('constructs Ok and Err results and distinguishes them with type guards', () => {
    const success = ok(42);
    const failure = err('boom');

    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
  });

  it('maps Ok values and short-circuits Err values', () => {
    expect(map(ok(5), (n) => n * 2)).toEqual(ok(10));
    expect(map(err('fail'), (n: number) => n * 2)).toEqual(err('fail'));

    expect(mapErr(ok(5), (e: string) => e.toUpperCase())).toEqual(ok(5));
    expect(mapErr(err('fail'), (e) => e.toUpperCase())).toEqual(err('FAIL'));
  });

  it('chains synchronous and asynchronous results via andThen and andThenAsync', async () => {
    expect(andThen(ok(3), (n) => ok(n + 1))).toEqual(ok(4));
    expect(andThen(err('stop'), (n: number) => ok(n + 1))).toEqual(err('stop'));

    await expect(andThenAsync(ok(3), (n) => Promise.resolve(ok(n * 3)))).resolves.toEqual(ok(9));
    await expect(
      andThenAsync(err('async-stop'), (n: number) => Promise.resolve(ok(n * 3))),
    ).resolves.toEqual(err('async-stop'));
  });

  it('combines lists of Results and returns first error encountered', () => {
    expect(combineResults([ok(1), ok(2), ok(3)])).toEqual(ok([1, 2, 3]));
    expect(combineResults([ok(1), err('first'), err('second')])).toEqual(err('first'));
  });

  it('pattern-matches Ok and Err branches with match', () => {
    expect(
      match(ok('yes'), {
        ok: (value) => `ok:${value}`,
        err: (error: string) => `err:${error}`,
      }),
    ).toBe('ok:yes');

    expect(
      match(err('no'), {
        ok: (value: string) => `ok:${value}`,
        err: (error) => `err:${error}`,
      }),
    ).toBe('err:no');
  });
});
