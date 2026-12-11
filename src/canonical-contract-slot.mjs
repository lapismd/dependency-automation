/** Canonical specifications own contracts; manifests and lockfiles own versions. */
export function intakeContractSlot(policy) {
  return [
    `<!-- dependency-intake:${policy.slot}:start -->`,
    "",
    "Dependency versions and integrity are verified from manifests and lockfiles.",
    "Routine version updates do not require changes to this specification contract.",
    "",
    `<!-- dependency-intake:${policy.slot}:end -->`,
  ].join("\n");
}
