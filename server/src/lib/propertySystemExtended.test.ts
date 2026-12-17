import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROPERTY_CATALOG,
  PROPERTY_CATEGORIES,
  filterPropertyDetails,
  getSubcategory,
  resolvePropertyCategoryId,
} from "./propertySystem";

describe("TRUVI expanded real-estate property catalogue", () => {
  it("contains all eight sectors and eighty defined subcategories", () => {
    expect(PROPERTY_CATEGORIES).toHaveLength(8);
    expect(PROPERTY_CATEGORIES.reduce((count, category) => count + category.subcategories.length, 0)).toBe(80);
  });

  it("provides detailed industrial, institutional, hospitality and land subtypes", () => {
    expect(getSubcategory("INDUSTRIAL", "INDUSTRIAL_PLOTS")?.fields.length).toBeGreaterThan(20);
    expect(getSubcategory("INSTITUTIONAL", "HOSPITALS")?.fields.some((field) => field.key === "hospitalBeds")).toBe(true);
    expect(getSubcategory("HOSPITALITY", "HOTELS")?.fields.some((field) => field.key === "hotelRoomCategory")).toBe(true);
    expect(getSubcategory("LAND_AGRICULTURE", "AGRICULTURAL_LAND")?.fields.some((field) => field.key === "landUseClassification")).toBe(true);
  });

  it("keeps land categories distinct and supports mixed-use and special-situation components", () => {
    const land = PROPERTY_CATEGORIES.find((category) => category.id === "LAND_AGRICULTURE");
    expect(land?.subcategories.map((subcategory) => subcategory.id)).toContain("AGRICULTURAL_LAND");
    expect(land?.subcategories.map((subcategory) => subcategory.id)).toContain("RESIDENTIAL_LAND");
    expect(getSubcategory("MIXED_USE", "MIXED_USE_TOWNSHIP")).toBeDefined();
    expect(getSubcategory("REDEVELOPMENT", "NCLT_INSOLVENCY")).toBeDefined();
  });

  it("resolves legacy category subtype IDs without rewriting existing project rows", () => {
    expect(resolvePropertyCategoryId("INDUSTRIAL", "INDUSTRIAL_SITE")).toBe("INDUSTRIAL");
    expect(resolvePropertyCategoryId("INSTITUTIONAL", "INSTITUTIONAL_SITE")).toBe("INSTITUTIONAL");
    expect(resolvePropertyCategoryId("HOSPITALITY", "HOSPITALITY_PROPERTY")).toBe("HOSPITALITY");
    expect(resolvePropertyCategoryId("LAND", "LAND_PARCEL")).toBe("LAND_AGRICULTURE");
    expect(resolvePropertyCategoryId("MIXED_USE", "MIXED_USE_PROJECT")).toBe("MIXED_USE");
    expect(resolvePropertyCategoryId("REDEVELOPMENT", "REDEVELOPMENT_PROJECT")).toBe("REDEVELOPMENT");
  });

  it("does not expose registered or internal facts to public visitors", () => {
    const visible = filterPropertyDetails({
      industrialZone: "Example Industrial Estate",
      industrialPowerLoad: 250,
    }, "INDUSTRIAL", "INDUSTRIAL_PLOTS", "GUEST", DEFAULT_PROPERTY_CATALOG);
    expect(visible).toEqual({ industrialZone: "Example Industrial Estate" });
  });

  it("never exposes internal special-situation finance facts to customers", () => {
    const visible = filterPropertyDetails({
      specialSituationType: "NCLT / insolvency",
      originalProjectName: "Legacy Project",
      outstandingDues: "Confidential finance information",
    }, "REDEVELOPMENT", "NCLT_INSOLVENCY", "PREMIUM", DEFAULT_PROPERTY_CATALOG);
    expect(visible.specialSituationType).toBe("NCLT / insolvency");
    expect(visible.originalProjectName).toBe("Legacy Project");
    expect(visible).not.toHaveProperty("outstandingDues");
  });

  it("includes category-specific amenity catalogues", () => {
    expect(DEFAULT_PROPERTY_CATALOG.categoryAmenities?.INDUSTRIAL?.length).toBeGreaterThan(0);
    expect(DEFAULT_PROPERTY_CATALOG.categoryAmenities?.HOSPITALITY?.length).toBeGreaterThan(0);
    expect(DEFAULT_PROPERTY_CATALOG.categoryAmenities?.LAND_AGRICULTURE?.length).toBeGreaterThan(0);
  });
});
