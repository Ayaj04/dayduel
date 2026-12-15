export function canViewPartnerStats(
  enabled: boolean,
  hasActivePartnership: boolean,
  partnerAllowsSharing: boolean,
) {
  return enabled && hasActivePartnership && partnerAllowsSharing;
}
