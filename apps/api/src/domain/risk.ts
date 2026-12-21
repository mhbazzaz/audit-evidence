export function scoreLikelihoodImpact(likelihood: number, impact: number) {
  if (![1, 2, 3, 4, 5].includes(likelihood) || ![1, 2, 3, 4, 5].includes(impact)) {
    throw new Error('Likelihood and impact must be integers from 1 to 5');
  }
  return likelihood * impact;
}

export function acceptanceExpired(expiresAt: Date, now = new Date()) {
  return expiresAt.getTime() <= now.getTime();
}
