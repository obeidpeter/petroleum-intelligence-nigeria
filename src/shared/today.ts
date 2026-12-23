/**
 * The date in Lagos (YYYY-MM-DD) at a moment. Nigeria is one hour ahead of UTC all year, so this
 * needs no list of time zones, which a host may leave out.
 */
export const dateInLagos = (moment: Date): string =>
  new Date(moment.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
