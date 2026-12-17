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
  const categoryAmenities = amenities.reduce<Record<string, ReturnType<typeof toAmenity>[]>>((grouped, amenity) => {
    if (amenity.categoryId && amenity.categoryId !== "COMMERCIAL") {
      (grouped[amenity.categoryId] ??= []).push(toAmenity(amenity));
    }
    return grouped;
  }, {});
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
    categoryAmenities,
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
    // Older clients may not echo categoryAmenities. Preserve those category-
    // scoped definitions rather than deleting data they do not understand.
    const preservedCategoryAmenities = catalog.categoryAmenities
      ? []
      : (await tx.select().from(propertyAmenities)).filter((item) => item.categoryId && item.categoryId !== "COMMERCIAL");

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

    const categoryAmenityRows = Object.entries(catalog.categoryAmenities ?? {}).flatMap(([categoryId, items]) =>
      categoryId === "COMMERCIAL" ? [] : items.map((amenity, sortOrder) => ({ ...amenity, categoryId, sortOrder })),
    );
    const amenityRows = [
      ...catalog.amenities.map((amenity, sortOrder) => ({ ...amenity, categoryId: null, sortOrder })),
      ...catalog.commercialAmenities.map((amenity, sortOrder) => ({ ...amenity, categoryId: "COMMERCIAL", sortOrder })),
      ...categoryAmenityRows,
      ...preservedCategoryAmenities.map((amenity) => ({
        id: amenity.amenityId,
        categoryId: amenity.categoryId!,
        label: amenity.label,
        group: amenity.group,
        statuses: amenity.statuses,
        sortOrder: amenity.sortOrder,
      })),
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

/**
 * Add newly-shipped defaults without overwriting admin-authored catalogue
 * values. Existing projects and property_details JSON are never modified.
 * This makes category expansion safe for databases that already persisted an
 * earlier catalogue version.
 */
export async function seedPropertyCatalogDefaults(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const [savedCategories, savedSubcategories, savedFields, savedAmenities, savedStatuses, savedTiers, [savedMedia]] = await Promise.all([
      tx.select().from(propertyCategories),
      tx.select().from(propertySubcategories),
      tx.select().from(propertyFieldDefinitions),
      tx.select().from(propertyAmenities),
      tx.select().from(propertyAmenityStatuses),
      tx.select().from(propertyAccessTiers),
      tx.select().from(propertyMediaRules).where(eq(propertyMediaRules.id, "DEFAULT")).limit(1),
    ]);

    const categoryIds = new Set(savedCategories.map((item) => item.id));
    const newCategories = DEFAULT_PROPERTY_CATALOG.categories
      .filter((item) => !categoryIds.has(item.id))
      .map((item, sortOrder) => ({
        id: item.id, label: item.label, projectType: item.projectType,
        notes: item.notes ?? null, sortOrder: savedCategories.length + sortOrder,
      }));
    if (newCategories.length) await tx.insert(propertyCategories).values(newCategories);

    // Replace old generic placeholders with detailed subcategories. Existing
    // custom field definitions are re-parented first so this migration never
    // cascades and deletes administrator-authored field metadata.
    const legacySubcategoryAliases: Record<string, string> = {
      INDUSTRIAL_SITE: "INDUSTRIAL_PLOTS",
      INSTITUTIONAL_SITE: "HOSPITALS",
      HOSPITALITY_PROPERTY: "HOTELS",
      LAND_PARCEL: "RAW_LAND",
      MIXED_USE_PROJECT: "MIXED_USE_TOWNSHIP",
      REDEVELOPMENT_PROJECT: "REDEVELOPMENT",
    };
    const legacySubcategoryIds = Object.keys(legacySubcategoryAliases);
    const subcategoryIds = new Set(savedSubcategories
      .filter((item) => !legacySubcategoryIds.includes(item.id))
      .map((item) => item.id));
    const newSubcategories = DEFAULT_PROPERTY_CATALOG.categories.flatMap((category) =>
      category.subcategories.filter((item) => !subcategoryIds.has(item.id)).map((item, sortOrder) => ({
        id: item.id,
        categoryId: category.id,
        label: item.label,
        minProjectPhotos: item.minProjectPhotos,
        minUnitPhotos: item.minUnitPhotos,
        sortOrder: savedSubcategories.length + sortOrder,
      })),
    );
    if (newSubcategories.length) await tx.insert(propertySubcategories).values(newSubcategories);

    for (const [legacyId, replacementId] of Object.entries(legacySubcategoryAliases)) {
      await tx.update(propertyFieldDefinitions)
        .set({ subcategoryId: replacementId })
        .where(eq(propertyFieldDefinitions.subcategoryId, legacyId));
      await tx.delete(propertySubcategories).where(eq(propertySubcategories.id, legacyId));
    }

    const fieldKey = (item: { key: string; scope: string; categoryId?: string | null; subcategoryId?: string | null }) =>
      [item.categoryId ?? "", item.subcategoryId ?? "", item.scope, item.key].join(":");
    const fieldKeys = new Set(savedFields.map(fieldKey));
    const fieldRows = [
      ...DEFAULT_PROPERTY_CATALOG.sharedFields.map((item, sortOrder) => toFieldRow(item, sortOrder)),
      ...DEFAULT_PROPERTY_CATALOG.categories.flatMap((category) => category.subcategories.flatMap((subcategory) =>
        subcategory.fields.map((item, sortOrder) => toFieldRow(item, sortOrder, category.id, subcategory.id)),
      )),
    ].filter((item) => !fieldKeys.has(fieldKey(item)));
    if (fieldRows.length) await tx.insert(propertyFieldDefinitions).values(fieldRows);

    const amenityKey = (item: { amenityId: string; categoryId: string | null }) => `${item.categoryId ?? ""}:${item.amenityId}`;
    const amenityKeys = new Set(savedAmenities.map(amenityKey));
    const newAmenities = [
      ...DEFAULT_PROPERTY_CATALOG.amenities.map((item, sortOrder) => ({ ...item, categoryId: null, sortOrder })),
      ...DEFAULT_PROPERTY_CATALOG.commercialAmenities.map((item, sortOrder) => ({ ...item, categoryId: "COMMERCIAL", sortOrder })),
      ...Object.entries(DEFAULT_PROPERTY_CATALOG.categoryAmenities ?? {}).flatMap(([categoryId, items]) =>
        items.map((item, sortOrder) => ({ ...item, categoryId, sortOrder })),
      ),
    ].filter((item) => !amenityKeys.has(`${item.categoryId ?? ""}:${item.id}`))
      .map((item) => ({
        amenityId: item.id, categoryId: item.categoryId, label: item.label,
        group: item.group, statuses: item.statuses, sortOrder: item.sortOrder,
      }));
    if (newAmenities.length) await tx.insert(propertyAmenities).values(newAmenities);

    const statusKeys = new Set(savedStatuses.map((item) => item.status));
    const newStatuses = DEFAULT_PROPERTY_CATALOG.amenityStatuses
      .filter((status) => !statusKeys.has(status))
      .map((status, sortOrder) => ({ status, sortOrder: savedStatuses.length + sortOrder }));
    if (newStatuses.length) await tx.insert(propertyAmenityStatuses).values(newStatuses);

    const tierIds = new Set(savedTiers.map((item) => item.id));
    const newTiers = DEFAULT_PROPERTY_CATALOG.accessTiers.filter((item) => !tierIds.has(item.id)).map((item, sortOrder) => ({
      ...item,
      matrix: DEFAULT_PROPERTY_CATALOG.accessMatrix[item.id],
      sortOrder: savedTiers.length + sortOrder,
    }));
    if (newTiers.length) await tx.insert(propertyAccessTiers).values(newTiers);

    if (!savedMedia) await tx.insert(propertyMediaRules).values({ id: "DEFAULT", ...DEFAULT_PROPERTY_CATALOG.mediaGuidelines });
  });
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

