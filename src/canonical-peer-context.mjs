/** Direct identity and every first-party peer remain immutable unless admitted.
 * Third-party peer contexts may refresh with the reviewed registry closure.
 */
export function registryPeerIdentity(value) {
  if (typeof value !== "string") return value;
  const primary = value.split("(")[0];
  const firstParty = [
    ...value.matchAll(/\((@(?:lapismd|lapis-notes)\/[^()]+)/g),
  ]
    .map((match) => match[1])
    .sort();
  return JSON.stringify([primary, firstParty]);
}
