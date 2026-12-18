import type { CountyWithStats } from "./counties.types.ts";

export const mapCounty = (c: CountyWithStats) => ({
  countyScore:
    c.uatsOver15000Count > 0
      ? Math.ceil((c.weightedStatusSum / (c.uatsOver15000Count * 4)) * 100)
      : 0,
  id: c?.id,
  slug: c?.slug,
  code: c?.code,
  name: c?.name,
  svgPath: c?.svgPath,
  viewBox: c?.viewBox,
  codeX: c?.codeX,
  codeY: c?.codeY,
  uatsCount: c?._count.uats,
  slotsStatusSum: c?.slotsStatusSum,
  uatsOver15000Count: c?.uatsOver15000Count,
  uatsStatus4Count: c?.uatsStatus4Count,
});
