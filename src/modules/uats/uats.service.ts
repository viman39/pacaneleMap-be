import type { UAT } from "../../generated/prisma/client.ts";
import { CountyNotFoundError } from "../counties/counties.errors.ts";
import { getCounty } from "../counties/counties.service.ts";
import * as repository from "./uats.repository.ts";
import type { CreateUatInput, UpdateUatInput } from "./uats.types.ts";

export function getAllUats(): Promise<UAT[]> {
  return repository.getAllUats();
}

export async function getAllUatsByCountyId(countyId: number) {
  const county = await getCounty(countyId);

  if (!county) {
    throw new CountyNotFoundError();
  }

  return repository.getAllByCountyId(countyId);
}

export function getUatById(uatId: number) {
  return repository.getUatById(uatId);
}

export async function createUat(data: CreateUatInput) {
  const county = await getCounty(data.countyId);

  if (!county) {
    throw new CountyNotFoundError();
  }

  return repository.insertUat(data);
}

export async function updateUat(uatId: number, updateData: UpdateUatInput) {
  if (
    updateData.countyId !== undefined &&
    !(await getCounty(updateData.countyId))
  )
    throw new CountyNotFoundError();
  return repository.updateUat(uatId, updateData);
}

export function deleteUat(uatId: number) {
  return repository.updateUat(uatId, {
    deleted: true,
  });
}
