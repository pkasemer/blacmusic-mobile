/**
 * Decides whether Blac can really be reached, apart from the app so it can be tested. One slow or lost request must not
 * put the app offline: it takes two checks in a row that get no answer. While unreachable it keeps checking, and one
 * answer brings the app back.
 */
export const RECHECK_EVERY_MS = 15_000;

export function createReachWatch({
  probe,
  onChange,
  wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
  every = RECHECK_EVERY_MS,
}: {
  probe: () => Promise<boolean>;
  onChange: (reachable: boolean) => void;
  wait?: (ms: number) => Promise<void>;
  every?: number;
}) {
  let reachable = true;
  let checking: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  function settle(next: boolean) {
    if (next) stop();
    else timer ??= setInterval(() => void check(), every);
    if (next === reachable) return;
    reachable = next;
    onChange(next);
  }

  /** Asks now, a second time if the first gets no answer. Calls made together share one check. */
  function check(): Promise<void> {
    checking ??= (async () => {
      if (await probe()) return settle(true);
      if (!reachable) return settle(false);
      await wait(1500);
      settle(await probe());
    })().finally(() => {
      checking = null;
    });
    return checking;
  }

  return {
    check,
    /** A request could not get through: worth a check, unless the app already knows. */
    suspect: () => (reachable ? check() : Promise.resolve()),
    stop,
  };
}
