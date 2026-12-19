const AVAILABILITY_CONFIRMATION_FRESHNESS_MS = 30 * 24 * 60 * 60 * 1000;

export type MarketAvailabilitySnapshot = {
  marketAvailabilityStatus?: string | null;
  lastAvailabilityConfirmedAt?: string | Date | null;
};

export function isMarketAvailabilityFresh(unit: MarketAvailabilitySnapshot): boolean {
  if (unit.marketAvailabilityStatus !== "AVAILABLE" || !unit.lastAvailabilityConfirmedAt) return false;
  const confirmedAt = unit.lastAvailabilityConfirmedAt instanceof Date
    ? unit.lastAvailabilityConfirmedAt.getTime()
    : new Date(unit.lastAvailabilityConfirmedAt).getTime();
  return Number.isFinite(confirmedAt) && Date.now() - confirmedAt <= AVAILABILITY_CONFIRMATION_FRESHNESS_MS;
}

export function getMarketAvailabilityDisplay(unit: MarketAvailabilitySnapshot): {
  label: string;
  className: string;
  isFreshAvailable: boolean;
} {
  const status = (unit.marketAvailabilityStatus || "UNVERIFIED").toUpperCase();
  if (status === "AVAILABLE") {
    const fresh = isMarketAvailabilityFresh(unit);
    return fresh
      ? { label: "Available", className: "border-green-700/60 bg-green-900/40 text-green-300", isFreshAvailable: true }
      : { label: "Needs reconfirmation", className: "border-amber-700/60 bg-amber-900/30 text-amber-200", isFreshAvailable: false };
  }
  const labels: Record<string, string> = {
    RESERVED: "Reserved", BOOKED: "Booked", SOLD: "Sold", ON_HOLD: "On hold",
    UNDER_NEGOTIATION: "Under negotiation", LEASED: "Leased", OCCUPIED: "Occupied",
    NOT_FOR_SALE: "Not for sale", UNVERIFIED: "Not verified",
  };
  const className = ["SOLD", "BOOKED"].includes(status)
    ? "border-red-700/60 bg-red-900/30 text-red-200"
    : status === "RESERVED"
      ? "border-sky-700/60 bg-sky-900/30 text-sky-200"
      : "border-amber-700/60 bg-amber-900/30 text-amber-200";
  return {
    label: labels[status] ?? status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()),
    className,
    isFreshAvailable: false,
  };
}
