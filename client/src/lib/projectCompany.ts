import type { Project } from "@/types";

/** Public listing attribution should use the registered company, not an account holder's name. */
export function listedCompanyName(developer: Project["developerId"]): string | null {
  if (!developer || typeof developer !== "object") return null;
  return developer.companyName?.trim() || developer.developerProfile?.companyName?.trim() || null;
}
