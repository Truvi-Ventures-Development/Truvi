import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db";
import { subscriptions } from "../db/schema";
import type { PropertyAccessTier } from "./propertySystem";

export interface PropertyViewer {
  userId: string;
  role: string;
}

/**
 * Read access is resolved on the server. A paid tier only applies to a buyer
 * with an active Buyer Pro subscription; other signed-in visitors get the
 * registered tier. Owners/admins are handled separately by their route.
 */
export async function getPropertyAccessTier(db: Db, viewer?: PropertyViewer | null): Promise<PropertyAccessTier> {
  if (!viewer) return "GUEST";
  if (viewer.role === "ADMIN") return "PREMIUM";
  if (viewer.role === "BUYER") {
    const [activePro] = await db.select({ id: subscriptions._id })
      .from(subscriptions)
      .where(and(
        eq(subscriptions.userId, viewer.userId),
        eq(subscriptions.status, "ACTIVE"),
        inArray(subscriptions.internalPlanId, ["buyer_pro_monthly", "buyer_pro_yearly"]),
      ))
      .limit(1);
    if (activePro) return "PREMIUM";
  }
  return "REGISTERED";
}
