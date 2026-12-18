import { aggregateStats, emptyStats } from "./counties.stats.ts";
import type {
  CreateCountyInput,
  CountyWithStats,
  UpdateCountyInput,
} from "./counties.types.ts";
import * as repository from "./counties.repository.ts";

export function createCounty(countyData: CreateCountyInput) {
  return repository.insertCounty(countyData);
}

export async function getAllCounties(): Promise<CountyWithStats[]> {
  const [counties, groups] = await Promise.all([
    repository.getAllCounties(),
    repository.getUatStatsByCounty(),
  ]);
  const stats = aggregateStats(groups);
  return counties.map((county) => ({
    ...county,
    ...(stats.get(county.id) ?? emptyStats),
  }));
}

export async function getCounty(id: number): Promise<CountyWithStats | null> {
  const [county, groups] = await Promise.all([
    repository.getCountyById(id),
    repository.getUatStatsByCounty(id),
  ]);
  return county
    ? { ...county, ...(aggregateStats(groups).get(id) ?? emptyStats) }
    : null;
}

export function updateCounty(id: number, data: UpdateCountyInput) {
  return repository.updateCounty(id, data);
}

export function deleteCounty(id: number) {
  return repository.updateCounty(id, {
    deleted: true,
  });
}
