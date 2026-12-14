import { asc, eq } from "drizzle-orm";
import type { Db } from "../db";
import {
  propertyAccessTiers,
  propertyAmenities,
  propertyAmenityStatuses,
  propertyCategories,
  propertyFieldDefinitions,
  propertyMediaRules,
  propertySubcategories,
} from "../db/schema";
import {
  DEFAULT_PROPERTY_CATALOG,
  type PropertyCatalog,
  type PropertyFieldDefinition,
} from "./propertySystem";

/** Load the normalized admin catalogue; use code defaults until first save. */
export async function loadPropertyCatalog(db: Db): Promise<PropertyCatalog> {
  const [categories, subcategories, fields, amenities, amenityStatuses, accessTiers, [mediaRules]] = await Promise.all([
    db.select().from(propertyCategories).orderBy(asc(propertyCategories.sortOrder)),
    db.select().from(propertySubcategories).orderBy(asc(propertySubcategories.sortOrder)),
    db.select().from(propertyFieldDefinitions).orderBy(asc(propertyFieldDefinitions.sortOrder)),
    db.select().from(propertyAmenities).orderBy(asc(propertyAmenities.sortOrder)),
    db.select().from(propertyAmenityStatuses).orderBy(asc(propertyAmenityStatuses.sortOrder)),
    db.select().from(propertyAccessTiers).orderBy(asc(propertyAccessTiers.sortOrder)),
    db.select().from(propertyMediaRules).where(eq(propertyMediaRules.id, "DEFAULT")).limit(1),
  ]);
  if (categories.length === 0) return DEFAULT_PROPERTY_CATALOG;

  const toField = (row: typeof fields[number]): PropertyFieldDefinition => ({
    key: row.key,
    label: row.label,
    scope: row.scope as PropertyFieldDefinition["scope"],
    type: row.type as PropertyFieldDefinition["type"],
    required: row.required,
    unit: row.unit ?? undefined,
    options: row.options ?? undefined,
    access: row.accessTier as PropertyFieldDefinition["access"],
    group: row.fieldGroup,
  });
  const sharedFields = fields.filter((field) => !field.categoryId && !field.subcategoryId).map(toField);
  const result: PropertyCatalog["categories"] = categories.map((category) => ({
    id: category.id,
    label: category.label,
    projectType: category.projectType,
    notes: category.notes ?? undefined,
    subcategories: subcategories.filter((subcategory) => subcategory.categoryId === category.id).map((subcategory) => ({
      id: subcategory.id,
      label: subcategory.label,
      minProjectPhotos: subcategory.minProjectPhotos,
      minUnitPhotos: subcategory.minUnitPhotos,
      fields: fields.filter((field) => field.subcategoryId === subcategory.id).map(toField),
    })),
  }));
  const toAmenity = (row: typeof amenities[number]) => ({
    id: row.amenityId,
    label: row.label,
    group: row.group,
    statuses: row.statuses,
  });
  const globalAmenities = amenities.filter((amenity) => !amenity.categoryId).map(toAmenity);
  const commercialAmenities = amenities.filter((amenity) => amenity.categoryId === "COMMERCIAL").map(toAmenity);
  const tierById = new Map(accessTiers.map((tier) => [tier.id, tier]));
  const tiers: PropertyCatalog["accessTiers"] = ["GUEST", "REGISTERED", "PREMIUM"].map((id) => {
    const row = tierById.get(id);
    const fallback = DEFAULT_PROPERTY_CATALOG.accessTiers.find((tier) => tier.id === id)!;
    return row ? { id: id as "GUEST" | "REGISTERED" | "PREMIUM", label: row.label, description: row.description } : fallback;
  });
  const accessMatrix: PropertyCatalog["accessMatrix"] = {
    GUEST: tierById.get("GUEST")?.matrix ?? DEFAULT_PROPERTY_CATALOG.accessMatrix.GUEST,
    REGISTERED: tierById.get("REGISTERED")?.matrix ?? DEFAULT_PROPERTY_CATALOG.accessMatrix.REGISTERED,
    PREMIUM: tierById.get("PREMIUM")?.matrix ?? DEFAULT_PROPERTY_CATALOG.accessMatrix.PREMIUM,
  };

  return {
    categories: result,
    sharedFields,
    amenities: globalAmenities,
    commercialAmenities,
    accessTiers: tiers,
    accessMatrix,
    mediaGuidelines: mediaRules ? {
      projectPhotosMinimum: mediaRules.projectPhotosMinimum,
      maximumImagesPerGallery: mediaRules.maximumImagesPerGallery,
      recommendedImagePixels: mediaRules.recommendedImagePixels,
      minimumImagePixels: mediaRules.minimumImagePixels,
      minimumImageWidth: mediaRules.minimumImageWidth,
      minimumImageHeight: mediaRules.minimumImageHeight,
      imageMaxBytes: mediaRules.imageMaxBytes,
      brochureFormat: mediaRules.brochureFormat,
      brochureMaxBytes: mediaRules.brochureMaxBytes,
      distinguishActualFromSample: mediaRules.distinguishActualFromSample,
      generateCropVariants: mediaRules.generateCropVariants,
      detectDuplicatePhotos: mediaRules.detectDuplicatePhotos,
    } : DEFAULT_PROPERTY_CATALOG.mediaGuidelines,
    amenityStatuses: amenityStatuses.length ? amenityStatuses.map((status) => status.status) : DEFAULT_PROPERTY_CATALOG.amenityStatuses,
  };
}

/** Replace catalogue definitions atomically; project/unit fact documents stay untouched. */
export async function savePropertyCatalog(db: Db, catalog: PropertyCatalog): Promise<PropertyCatalog> {
  await db.transaction(async (tx) => {
    // Delete dependent definitions first so category/subcategory foreign keys
    // never cascade into property listings. These tables only describe forms.
    await tx.delete(propertyFieldDefinitions);
    await tx.delete(propertyAmenities);
    await tx.delete(propertyAmenityStatuses);
    await tx.delete(propertyAccessTiers);
    await tx.delete(propertyMediaRules);
    await tx.delete(propertySubcategories);
    await tx.delete(propertyCategories);

    if (catalog.categories.length) {
      await tx.insert(propertyCategories).values(catalog.categories.map((category, sortOrder) => ({
        id: category.id,
        label: category.label,
        projectType: category.projectType,
        notes: category.notes ?? null,
        sortOrder,
      })));
    }
    const subcategoryRows = catalog.categories.flatMap((category) => category.subcategories.map((subcategory, sortOrder) => ({
      id: subcategory.id,
      categoryId: category.id,
      label: subcategory.label,
      minProjectPhotos: subcategory.minProjectPhotos,
      minUnitPhotos: subcategory.minUnitPhotos,
      sortOrder,
    })));
    if (subcategoryRows.length) await tx.insert(propertySubcategories).values(subcategoryRows);

    const fieldRows = [
      ...catalog.sharedFields.map((field, sortOrder) => toFieldRow(field, sortOrder)),
      ...catalog.categories.flatMap((category) => category.subcategories.flatMap((subcategory) =>
        subcategory.fields.map((field, sortOrder) => toFieldRow(field, sortOrder, category.id, subcategory.id)),
      )),
    ];
    if (fieldRows.length) await tx.insert(propertyFieldDefinitions).values(fieldRows);

    const amenityRows = [
      ...catalog.amenities.map((amenity, sortOrder) => ({ ...amenity, categoryId: null, sortOrder })),
      ...catalog.commercialAmenities.map((amenity, sortOrder) => ({ ...amenity, categoryId: "COMMERCIAL", sortOrder })),
    ];
    if (amenityRows.length) await tx.insert(propertyAmenities).values(amenityRows.map((amenity) => ({
      amenityId: amenity.id,
      categoryId: amenity.categoryId,
      label: amenity.label,
      group: amenity.group,
      statuses: amenity.statuses,
      sortOrder: amenity.sortOrder,
    })));
    if (catalog.amenityStatuses.length) {
      await tx.insert(propertyAmenityStatuses).values(catalog.amenityStatuses.map((status, sortOrder) => ({ status, sortOrder })));
    }

    await tx.insert(propertyAccessTiers).values(catalog.accessTiers.map((tier, sortOrder) => ({
      ...tier,
      sortOrder,
      matrix: catalog.accessMatrix[tier.id],
    })));
    await tx.insert(propertyMediaRules).values({ id: "DEFAULT", ...catalog.mediaGuidelines });
  });
  return loadPropertyCatalog(db);
}

function toFieldRow(field: PropertyFieldDefinition, sortOrder: number, categoryId?: string, subcategoryId?: string) {
  return {
    key: field.key,
    label: field.label,
    scope: field.scope,
    type: field.type,
    required: field.required ?? false,
    unit: field.unit ?? null,
    options: field.options ?? null,
    accessTier: field.access,
    fieldGroup: field.group,
    categoryId: categoryId ?? null,
    subcategoryId: subcategoryId ?? null,
    sortOrder,
  };
}

