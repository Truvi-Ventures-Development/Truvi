/**
 * Extensible property catalogue used by project creation, inventory capture and
 * public field-level access filtering. Existing projectType and unit status
 * values remain valid; subcategories and subtype facts are additive metadata.
 */
export type PropertyAccessTier = "GUEST" | "REGISTERED" | "PREMIUM";
export type PropertyFieldScope = "PROJECT" | "UNIT";
export type PropertyFieldType = "text" | "textarea" | "number" | "boolean" | "date" | "select";

export interface PropertyFieldDefinition {
  key: string;
  label: string;
  scope: PropertyFieldScope;
  type: PropertyFieldType;
  required?: boolean;
  unit?: string;
  options?: string[];
  access: PropertyAccessTier;
  group: string;
}

export interface PropertySubcategory {
  id: string;
  label: string;
  minProjectPhotos: number;
  minUnitPhotos: number;
  fields: PropertyFieldDefinition[];
}

export interface PropertyCategory {
  id: string;
  label: string;
  projectType: string;
  subcategories: PropertySubcategory[];
  notes?: string;
}

const f = (
  key: string,
  label: string,
  scope: PropertyFieldScope = "UNIT",
  type: PropertyFieldType = "text",
  options?: string[],
  access: PropertyAccessTier = "REGISTERED",
  unit?: string,
  group = "Property details",
): PropertyFieldDefinition => ({ key, label, scope, type, options, access, unit, group });

const residential: PropertyCategory = {
  id: "RESIDENTIAL",
  label: "Residential",
  projectType: "RESIDENTIAL",
  subcategories: [
    {
      id: "RESIDENTIAL_PLOTS", label: "Residential Plots", minProjectPhotos: 3, minUnitPhotos: 3,
      fields: [f("plotLength", "Plot length", "UNIT", "number", undefined, "REGISTERED", "ft"), f("plotWidth", "Plot width", "UNIT", "number", undefined, "REGISTERED", "ft"), f("plotFacing", "Facing", "UNIT", "select", ["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"]), f("roadWidth", "Road width", "UNIT", "number", undefined, "REGISTERED", "ft"), f("cornerPlot", "Corner plot", "UNIT", "boolean"), f("parkFacing", "Park facing", "UNIT", "boolean"), f("boundaryWall", "Boundary wall", "UNIT", "boolean"), f("landUse", "Land use", "UNIT", "text"), f("permittedFloors", "Permitted floors", "UNIT", "number"), f("farFsi", "FAR / FSI", "UNIT", "number"), f("electricityAvailable", "Electricity available", "UNIT", "boolean"), f("waterAvailable", "Water available", "UNIT", "boolean")],
    },
    {
      id: "APARTMENTS", label: "Apartments / Flats", minProjectPhotos: 3, minUnitPhotos: 5,
      fields: [f("bhk", "BHK", "UNIT", "select", ["Studio", "1 BHK", "2 BHK", "3 BHK", "4 BHK", "5+ BHK"]), f("tower", "Tower / building", "UNIT"), f("floor", "Floor", "UNIT", "number"), f("totalFloors", "Total floors", "UNIT", "number"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("superBuiltUpArea", "Super built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("bedrooms", "Bedrooms", "UNIT", "number"), f("bathrooms", "Bathrooms", "UNIT", "number"), f("balconies", "Balconies", "UNIT", "number"), f("facing", "Facing", "UNIT", "text"), f("furnishing", "Furnishing", "UNIT", "select", ["Unfurnished", "Semi-furnished", "Furnished"]), f("parking", "Parking spaces", "UNIT", "number"), f("lift", "Lift access", "UNIT", "boolean")],
    },
    {
      id: "VILLAS", label: "Villas", minProjectPhotos: 3, minUnitPhotos: 7,
      fields: [f("villaType", "Villa type", "UNIT"), f("plotArea", "Plot area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("bedrooms", "Bedrooms", "UNIT", "number"), f("bathrooms", "Bathrooms", "UNIT", "number"), f("balconies", "Balconies", "UNIT", "number"), f("floors", "Floors", "UNIT", "number"), f("privateGarden", "Private garden", "UNIT", "boolean"), f("terrace", "Private terrace", "UNIT", "boolean"), f("pool", "Private pool", "UNIT", "boolean"), f("parkingCapacity", "Parking capacity", "UNIT", "number"), f("servantRoom", "Servant room", "UNIT", "boolean"), f("furnishing", "Furnishing", "UNIT", "select", ["Unfurnished", "Semi-furnished", "Furnished"])],
    },
    {
      id: "DUPLEX", label: "Duplex Homes", minProjectPhotos: 3, minUnitPhotos: 6,
      fields: [f("duplexType", "Duplex type"), f("levels", "Levels", "UNIT", "number"), f("lowerLevelArea", "Lower level area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("upperLevelArea", "Upper level area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("bedrooms", "Bedrooms", "UNIT", "number"), f("bathrooms", "Bathrooms", "UNIT", "number"), f("balconies", "Balconies", "UNIT", "number"), f("privateStaircase", "Private staircase", "UNIT", "boolean"), f("terrace", "Terrace", "UNIT", "boolean"), f("parking", "Parking spaces", "UNIT", "number"), f("furnishing", "Furnishing", "UNIT", "text")],
    },
    {
      id: "ROW_HOUSES", label: "Row Houses", minProjectPhotos: 3, minUnitPhotos: 6,
      fields: [f("rowOrCluster", "Row / cluster"), f("plotArea", "Plot area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("frontage", "Frontage", "UNIT", "number", undefined, "REGISTERED", "ft"), f("floors", "Floors", "UNIT", "number"), f("bedrooms", "Bedrooms", "UNIT", "number"), f("bathrooms", "Bathrooms", "UNIT", "number"), f("sharedWalls", "Shared walls", "UNIT", "number"), f("cornerUnit", "Corner unit", "UNIT", "boolean"), f("backyard", "Backyard", "UNIT", "boolean"), f("parking", "Parking spaces", "UNIT", "number")],
    },
    {
      id: "AFFORDABLE_HOUSING", label: "Affordable Housing", minProjectPhotos: 3, minUnitPhotos: 5,
      fields: [f("actualUnitType", "Unit type"), f("incomeSegment", "Income segment", "UNIT", "select", ["EWS", "LIG", "MIG", "HIG"]), f("schemeName", "Scheme name", "PROJECT", "text", undefined, "GUEST", undefined, "Scheme & eligibility"), f("eligibility", "Eligibility criteria", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Scheme & eligibility"), f("incomeLimit", "Income limit", "PROJECT", "text", undefined, "REGISTERED", undefined, "Scheme & eligibility"), f("subsidy", "Subsidy details", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Scheme & eligibility"), f("allotmentProcess", "Allotment process", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Scheme & eligibility"), f("resaleRestrictions", "Resale / occupancy restrictions", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Scheme & eligibility"), f("schemeReference", "Official scheme reference", "PROJECT", "text", undefined, "REGISTERED", undefined, "Scheme & eligibility")],
    },
    {
      id: "LUXURY_HOUSING", label: "Luxury Housing", minProjectPhotos: 3, minUnitPhotos: 7,
      fields: [f("actualUnitType", "Unit type"), f("segment", "Luxury segment"), f("privateLift", "Private lift", "UNIT", "boolean"), f("privatePool", "Private pool", "UNIT", "boolean"), f("privateTerrace", "Private terrace", "UNIT", "boolean"), f("concierge", "Concierge service", "PROJECT", "boolean"), f("smartHome", "Smart home features", "UNIT", "textarea"), f("specifications", "Specifications", "UNIT", "textarea"), f("ceilingHeight", "Ceiling height", "UNIT", "number", undefined, "REGISTERED", "ft"), f("view", "View", "UNIT", "text"), f("staffAccommodation", "Staff accommodation", "UNIT", "boolean"), f("parkingCapacity", "Parking capacity", "UNIT", "number")],
    },
    {
      id: "STUDIO_APARTMENTS", label: "Studio Apartments", minProjectPhotos: 3, minUnitPhotos: 4,
      fields: [f("layout", "Studio layout"), f("tower", "Tower / building"), f("floor", "Floor", "UNIT", "number"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"), f("kitchenetteType", "Kitchenette type"), f("bathrooms", "Bathrooms", "UNIT", "number"), f("balcony", "Balcony", "UNIT", "boolean"), f("furnishing", "Furnishing", "UNIT", "text"), f("parking", "Parking", "UNIT", "boolean")],
    },
    {
      id: "INTEGRATED_TOWNSHIP", label: "Integrated Township", minProjectPhotos: 6, minUnitPhotos: 3,
      fields: [f("landArea", "Total land area", "PROJECT", "number", undefined, "GUEST", "acres", "Township plan"), f("sectors", "Sectors / clusters", "PROJECT", "number", undefined, "REGISTERED", undefined, "Township plan"), f("residentialComponents", "Residential components", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("commercialComponents", "Commercial components", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("roadNetwork", "Road network", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("openSpace", "Open space", "PROJECT", "text", undefined, "REGISTERED", undefined, "Township plan"), f("clubhouse", "Clubhouse", "PROJECT", "boolean", undefined, "REGISTERED", undefined, "Township plan"), f("school", "School / education", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("healthcare", "Healthcare", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("retail", "Retail", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan"), f("utilities", "Utilities", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Township plan")],
    },
    {
      id: "SENIOR_LIVING", label: "Senior Living", minProjectPhotos: 3, minUnitPhotos: 5,
      fields: [f("accommodationType", "Accommodation type"), f("agePolicy", "Age policy", "PROJECT", "text", undefined, "GUEST", undefined, "Care & services"), f("careModel", "Independent / assisted care", "PROJECT", "select", ["Independent", "Assisted", "Both"], "REGISTERED", undefined, "Care & services"), f("wheelchairAccess", "Wheelchair access", "PROJECT", "boolean", undefined, "REGISTERED", undefined, "Care & services"), f("emergencyResponse", "Emergency response", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Care & services"), f("medicalSupport", "Medical support", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Care & services"), f("nursing", "Nursing support", "PROJECT", "boolean", undefined, "REGISTERED", undefined, "Care & services"), f("meals", "Meals", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Care & services"), f("housekeeping", "Housekeeping", "PROJECT", "boolean", undefined, "REGISTERED", undefined, "Care & services"), f("careCharges", "Care charges", "PROJECT", "text", undefined, "PREMIUM", undefined, "Care & services"), f("visitingPolicy", "Visiting policy", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Care & services"), f("occupancyTerms", "Occupancy terms", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Care & services")],
    },
    {
      id: "STUDENT_HOUSING", label: "Student Housing", minProjectPhotos: 3, minUnitPhotos: 4,
      fields: [f("roomType", "Room type"), f("sharing", "Sharing", "UNIT", "number"), f("bedNumber", "Bed number"), f("bathroomType", "Bathroom type"), f("genderPolicy", "Gender policy", "PROJECT", "text", undefined, "GUEST"), f("nearbyInstitutions", "Nearby institutions", "PROJECT", "textarea"), f("mess", "Mess / meals", "PROJECT", "boolean"), f("studyTable", "Study table", "UNIT", "boolean"), f("wifi", "Wi-Fi", "PROJECT", "boolean"), f("laundry", "Laundry", "PROJECT", "boolean"), f("curfew", "Curfew", "PROJECT", "text"), f("minimumStay", "Minimum stay", "PROJECT", "text")],
    },
    {
      id: "CO_LIVING", label: "Co-living", minProjectPhotos: 3, minUnitPhotos: 4,
      fields: [f("roomType", "Private / shared room"), f("occupancy", "Occupancy", "UNIT", "number"), f("bedNumber", "Bed number"), f("bathroomType", "Bathroom type"), f("furnishing", "Furnishing"), f("sharedKitchen", "Shared kitchen", "PROJECT", "boolean"), f("housekeeping", "Housekeeping", "PROJECT", "boolean"), f("laundry", "Laundry", "PROJECT", "boolean"), f("wifi", "Wi-Fi", "PROJECT", "boolean"), f("utilitiesIncluded", "Utilities included", "PROJECT", "boolean"), f("minimumStay", "Minimum stay", "PROJECT", "text"), f("noticePeriod", "Notice period", "PROJECT", "text")],
    },
  ],
};

const commercialSubtypes = [
  ["OFFICE_SPACES", "Office Spaces"], ["IT_PARKS", "IT Parks"], ["RETAIL_SHOPS", "Retail Shops"],
  ["SHOPPING_MALLS", "Shopping Malls"], ["SHOWROOMS", "Showrooms"], ["BUSINESS_PARKS", "Business Parks"],
  ["CO_WORKING", "Co-working Spaces"], ["FOOD_COURTS", "Food Courts"], ["COMMERCIAL_FLOORS", "Commercial Floors"],
  ["COMMERCIAL_BUILDINGS", "Commercial Buildings"],
];
const commercialFields = [
  f("commercialUse", "Permitted commercial use", "UNIT", "text", undefined, "GUEST"),
  f("floor", "Floor", "UNIT", "number"), f("carpetArea", "Carpet area", "UNIT", "number", undefined, "REGISTERED", "sq ft"),
  f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft"),
  f("frontage", "Frontage", "UNIT", "number", undefined, "REGISTERED", "ft"),
  f("powerLoad", "Power load", "UNIT", "text"), f("parking", "Parking spaces", "UNIT", "number"),
  f("furnishing", "Furnishing / fit-out", "UNIT", "select", ["Warm shell", "Bare shell", "Fitted", "Furnished"]),
  f("transactionType", "Transaction", "UNIT", "select", ["Sale", "Rent", "Lease", "Service / Membership"], "GUEST", undefined, "Commercial terms"),
  f("priceBasis", "Price basis", "UNIT", "select", ["Total", "Per sq ft", "Per month", "Per year"], "REGISTERED", undefined, "Commercial terms"),
  f("securityDeposit", "Security deposit", "UNIT", "number", undefined, "PREMIUM", undefined, "Commercial terms"),
  f("leaseTerm", "Lease term", "UNIT", "text", undefined, "REGISTERED", undefined, "Commercial terms"),
  f("maintenanceCharges", "Maintenance charges", "UNIT", "number", undefined, "REGISTERED", undefined, "Commercial terms"),
  f("negotiable", "Price negotiable", "UNIT", "boolean", undefined, "GUEST", undefined, "Commercial terms"),
];

const genericCategory = (
  id: string, label: string, projectType: string, subtypeNames: Array<[string, string]>, note?: string,
): PropertyCategory => ({
  id, label, projectType, notes: note,
  subcategories: subtypeNames.map(([subId, subLabel]) => ({ id: subId, label: subLabel, minProjectPhotos: 3, minUnitPhotos: 3, fields: [
    f("landArea", "Site / land area", "PROJECT", "number", undefined, "GUEST", "acres"),
    f("phaseOrBlock", "Phase / block / zone", "UNIT", "text", undefined, "GUEST"),
    f("permittedUse", "Permitted use", "PROJECT", "textarea", undefined, "REGISTERED"),
    f("infrastructure", "Infrastructure / services", "PROJECT", "textarea", undefined, "REGISTERED"),
    f("transactionType", "Transaction type", "UNIT", "select", ["Sale", "Rent", "Lease"], "GUEST"),
    f("priceBasis", "Price basis", "UNIT", "text", undefined, "REGISTERED"),
    f("additionalCharges", "Additional charges", "UNIT", "textarea", undefined, "REGISTERED"),
    f("negotiable", "Negotiable", "UNIT", "boolean", undefined, "GUEST"),
  ] })),
});

export const PROPERTY_CATEGORIES: PropertyCategory[] = [
  residential,
  { id: "COMMERCIAL", label: "Commercial", projectType: "COMMERCIAL", subcategories: commercialSubtypes.map(([id, label]) => ({ id, label, minProjectPhotos: 3, minUnitPhotos: 5, fields: commercialFields })) },
  genericCategory("INDUSTRIAL", "Industrial", "INDUSTRIAL", [["INDUSTRIAL_SITE", "Industrial site / facility"]], "Industrial subtype detail was unavailable in the source conversation; add the specific subtype and attributes through custom property fields."),
  genericCategory("INSTITUTIONAL", "Institutional", "INSTITUTIONAL", [["INSTITUTIONAL_SITE", "Institutional property"]], "Institutional subtype detail was unavailable in the source conversation; the metadata model accepts additional fields."),
  genericCategory("HOSPITALITY", "Hospitality", "HOSPITALITY", [["HOSPITALITY_PROPERTY", "Hospitality property"]], "Hospitality subtype detail was unavailable in the source conversation; the metadata model accepts additional fields."),
  genericCategory("LAND_AGRICULTURE", "Land & Agriculture", "LAND", [["AGRICULTURAL_LAND", "Agricultural land"], ["LAND_PARCEL", "Land parcel"]], "Land/agriculture subtype detail was unavailable in the source conversation; the metadata model accepts additional fields."),
  genericCategory("MIXED_USE", "Mixed-use Development", "MIXED_USE", [["MIXED_USE_PROJECT", "Mixed-use development"]], "A mixed-use project can carry multiple component uses in propertyDetails."),
  genericCategory("REDEVELOPMENT", "Special Situation & Redevelopment", "REDEVELOPMENT", [["REDEVELOPMENT_PROJECT", "Redevelopment / special situation"]], "Specific source fields were unavailable; add them as custom property fields."),
];

export const PROPERTY_SHARED_FIELDS: PropertyFieldDefinition[] = [
  f("amenities", "Amenities", "PROJECT", "textarea", undefined, "GUEST", undefined, "Amenities"),
  f("landArea", "Total land area", "PROJECT", "number", undefined, "GUEST", "acres", "Project scale"),
  f("projectPhaseCount", "Number of phases", "PROJECT", "number", undefined, "REGISTERED", undefined, "Project scale"),
  f("unitCount", "Total homes / spaces / plots", "PROJECT", "number", undefined, "GUEST", undefined, "Project scale"),
  f("towerCount", "Towers / buildings", "PROJECT", "number", undefined, "REGISTERED", undefined, "Project scale"),
  f("projectStartDate", "Construction start", "PROJECT", "date", undefined, "REGISTERED", undefined, "Project timeline"),
  f("expectedCompletionDate", "Expected completion", "PROJECT", "date", undefined, "GUEST", undefined, "Project timeline"),
  f("reraValidityDate", "Registration validity", "PROJECT", "date", undefined, "REGISTERED", undefined, "Legal & verification"),
  f("approvalAuthority", "Planning / registration authority", "PROJECT", "text", undefined, "GUEST", undefined, "Legal & verification"),
  f("litigationDisclosure", "Litigation disclosure", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Legal & verification"),
  f("priceRangeFrom", "Starting price", "PROJECT", "number", undefined, "GUEST", "INR", "Pricing"),
  f("priceRangeTo", "Price up to", "PROJECT", "number", undefined, "REGISTERED", "INR", "Pricing"),
  f("priceBasis", "Price basis / rate unit", "PROJECT", "text", undefined, "GUEST", undefined, "Pricing"),
  f("paymentPlan", "Payment plan", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Pricing"),
];

export const PROPERTY_AMENITIES = [
  { id: "electricity", label: "Electricity", group: "Utilities" }, { id: "water", label: "Water supply", group: "Utilities" },
  { id: "backup", label: "Power backup", group: "Utilities" }, { id: "lift", label: "Lift", group: "Utilities" },
  { id: "parking", label: "Parking", group: "Utilities" }, { id: "drainage", label: "Drainage", group: "Utilities" },
  { id: "gated", label: "Gated community", group: "Safety" }, { id: "cctv", label: "CCTV", group: "Safety" },
  { id: "security", label: "Security staff", group: "Safety" }, { id: "intercom", label: "Intercom", group: "Safety" },
  { id: "fireSafety", label: "Fire safety", group: "Safety" }, { id: "visitorManagement", label: "Visitor management", group: "Safety" },
  { id: "pool", label: "Swimming pool", group: "Recreation" }, { id: "gym", label: "Gym", group: "Recreation" },
  { id: "clubhouse", label: "Clubhouse", group: "Recreation" }, { id: "joggingTrack", label: "Jogging track", group: "Recreation" },
  { id: "yoga", label: "Yoga / meditation", group: "Recreation" }, { id: "indoorGames", label: "Indoor games", group: "Recreation" },
  { id: "sports", label: "Sports facilities", group: "Recreation" }, { id: "playArea", label: "Children's play area", group: "Recreation" },
  { id: "garden", label: "Garden", group: "Outdoor" }, { id: "park", label: "Park", group: "Outdoor" },
  { id: "landscaping", label: "Landscaping", group: "Outdoor" }, { id: "walkingPath", label: "Walking paths", group: "Outdoor" },
  { id: "seating", label: "Outdoor seating", group: "Outdoor" }, { id: "evCharging", label: "EV charging", group: "Sustainability" },
  { id: "rainwater", label: "Rainwater harvesting", group: "Sustainability" }, { id: "solar", label: "Solar power", group: "Sustainability" },
  { id: "wasteManagement", label: "Waste management", group: "Sustainability" }, { id: "wifi", label: "Wi-Fi", group: "Services" },
  { id: "housekeeping", label: "Housekeeping", group: "Services" },
].map((amenity) => ({ ...amenity, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] }));

const accessRank: Record<PropertyAccessTier, number> = { GUEST: 0, REGISTERED: 1, PREMIUM: 2 };

export function getSubcategory(categoryId?: string | null, subcategoryId?: string | null): PropertySubcategory | undefined {
  if (!categoryId || !subcategoryId) return undefined;
  return PROPERTY_CATEGORIES.find((category) => category.id === categoryId)?.subcategories.find((subcategory) => subcategory.id === subcategoryId);
}

export function resolvePropertyCategoryId(projectType?: string | null, subcategoryId?: string | null): string | undefined {
  if (subcategoryId && PROPERTY_CATEGORIES.some((category) => category.subcategories.some((subcategory) => subcategory.id === subcategoryId))) {
    return PROPERTY_CATEGORIES.find((category) => category.subcategories.some((subcategory) => subcategory.id === subcategoryId))?.id;
  }
  if (projectType === "APARTMENT" || projectType === "VILLA" || projectType === "PLOTTED") return "RESIDENTIAL";
  return PROPERTY_CATEGORIES.find((category) => category.projectType === projectType)?.id;
}

/** Validate JSON size and shape while retaining unknown custom fields privately. */
export function validatePropertyDetails(value: unknown): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: {} };
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, error: "Property details must be an object." };
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 100) return { ok: false, error: "A maximum of 100 property details is supported." };
  if (entries.some(([key]) => ["__proto__", "prototype", "constructor"].includes(key))) return { ok: false, error: "Invalid property detail key." };
  try {
    if (JSON.stringify(value).length > 50_000) return { ok: false, error: "Property details are too large (maximum 50 KB)." };
  } catch {
    return { ok: false, error: "Property details must be valid JSON." };
  }
  return { ok: true, value: value as Record<string, unknown> };
}

export function allPropertyFields(categoryId?: string | null, subcategoryId?: string | null): PropertyFieldDefinition[] {
  const categoryFields = getSubcategory(categoryId, subcategoryId)?.fields ?? [];
  const all = [...PROPERTY_SHARED_FIELDS, ...categoryFields];
  return all.filter((field, index) => all.findIndex((candidate) => candidate.key === field.key && candidate.scope === field.scope) === index);
}

/** Unknown custom keys are deliberately private on public responses. */
export function filterPropertyDetails(
  value: unknown,
  categoryId: string | null | undefined,
  subcategoryId: string | null | undefined,
  viewerTier: PropertyAccessTier,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const allowed = new Set(allPropertyFields(categoryId, subcategoryId)
    .filter((field) => accessRank[field.access] <= accessRank[viewerTier])
    .map((field) => field.key));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => allowed.has(key)));
}

export function validPropertyDetailKeys(categoryId?: string | null, subcategoryId?: string | null): Set<string> {
  return new Set(allPropertyFields(categoryId, subcategoryId).map((field) => field.key));
}
