/** Give up on something that does not answer. */
export const inTime = <T>(work: Promise<T>, ms: number) =>
  Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer')), ms))])
