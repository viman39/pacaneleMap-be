type StatusGroup = {
  countyId: number;
  slotsStatus: number | null;
  _count: { _all: number };
};
export function aggregateStats(groups: StatusGroup[]) {
  const result = new Map<
    number,
    {
      slotsStatusSum: number;
      weightedStatusSum: number;
      uatsOver15000Count: number;
      uatsStatus4Count: number;
    }
  >();
  for (const group of groups) {
    const stats = result.get(group.countyId) ?? {
      slotsStatusSum: 0,
      weightedStatusSum: 0,
      uatsOver15000Count: 0,
      uatsStatus4Count: 0,
    };
    const status = group.slotsStatus ?? 0;
    const count = group._count._all;
    stats.slotsStatusSum += status * count;
    stats.weightedStatusSum +=
      ([1, 2, 4].includes(status) ? status : 0) * count;
    stats.uatsOver15000Count += count;
    stats.uatsStatus4Count += status === 4 ? count : 0;
    result.set(group.countyId, stats);
  }
  return result;
}
export const emptyStats = {
  slotsStatusSum: 0,
  weightedStatusSum: 0,
  uatsOver15000Count: 0,
  uatsStatus4Count: 0,
};
