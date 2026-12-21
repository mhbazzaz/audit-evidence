export function percentagePoints(current: number | null, prior: number | null) {
  if (current === null || prior === null) return null;
  return Math.round((current - prior) * 10) / 10;
}

export function suppressCohort(sampleSize: number, minimum: number) {
  return sampleSize < minimum;
}

export function comparableFormulas(left: string, right: string, crosswalkApproved: boolean) {
  return left === right || crosswalkApproved;
}
