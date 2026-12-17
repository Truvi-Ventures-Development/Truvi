/**
 * Extensible property catalogue used by project creation, inventory capture and
 * public field-level access filtering. Existing projectType and unit status
 * values remain valid; subcategories and subtype facts are additive metadata.
 */
import { EXTENDED_CATEGORY_AMENITIES, EXTENDED_PROPERTY_CATEGORIES } from "./propertySystemExtended";

export type PropertyAccessTier = "GUEST" | "REGISTERED" | "PREMIUM";
export type PropertyFieldAccessTier = PropertyAccessTier | "INTERNAL";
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
  access: PropertyFieldAccessTier;
  group: string;
}

export interface PropertyAmenityDefinition {
  id: string;
  label: string;
  group: string;
  statuses: string[];
}

export interface PropertyMediaGuidelines {
  projectPhotosMinimum: number;
  maximumImagesPerGallery: number;
  recommendedImagePixels: string;
  minimumImagePixels: string;
  minimumImageWidth: number;
  minimumImageHeight: number;
  imageMaxBytes: number;
  brochureFormat: string;
  brochureMaxBytes: number;
  distinguishActualFromSample: boolean;
  generateCropVariants: boolean;
  detectDuplicatePhotos: boolean;
}

export interface PropertyCatalog {
  categories: PropertyCategory[];
  sharedFields: PropertyFieldDefinition[];
  amenities: PropertyAmenityDefinition[];
  commercialAmenities: PropertyAmenityDefinition[];
  /** Category-scoped amenity catalogues for non-commercial property sectors. */
  categoryAmenities?: Record<string, PropertyAmenityDefinition[]>;
  accessTiers: Array<{ id: PropertyAccessTier; label: string; description: string }>;
  accessMatrix: Record<PropertyAccessTier, string[]>;
  mediaGuidelines: PropertyMediaGuidelines;
  amenityStatuses: string[];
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
// Seventeen shared commercial inventory fields; each subtype adds a distinct
// set below. Sale, rent and lease values have separate fields so their units
// are never conflated in filters, exports, or buyer comparisons.
const commercialFields = [
  f("commercialUse", "Permitted commercial use", "UNIT", "select", ["Office", "Retail", "Food & beverage", "Showroom", "Co-working", "Mixed commercial", "Other"], "GUEST", undefined, "Commercial use"),
  f("floor", "Floor", "UNIT", "number", undefined, "GUEST", undefined, "Space & fit-out"),
  f("carpetArea", "Carpet area", "UNIT", "number", undefined, "GUEST", "sq ft", "Space & fit-out"),
  f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft", "Space & fit-out"),
  f("frontage", "Frontage", "UNIT", "number", undefined, "REGISTERED", "ft", "Space & fit-out"),
  f("powerLoad", "Sanctioned power load", "UNIT", "number", undefined, "REGISTERED", "kW", "Building services"),
  f("parking", "Parking spaces", "UNIT", "number", undefined, "GUEST", undefined, "Building services"),
  f("furnishing", "Furnishing / fit-out", "UNIT", "select", ["Warm shell", "Bare shell", "Fitted", "Furnished"], "REGISTERED", undefined, "Space & fit-out"),
  f("transactionType", "Transaction", "UNIT", "select", ["Sale", "Rent", "Lease", "Service / Membership"], "GUEST", undefined, "Commercial terms"),
  f("salePrice", "Sale price", "UNIT", "number", undefined, "GUEST", "INR", "Commercial terms"),
  f("monthlyRent", "Monthly rent", "UNIT", "number", undefined, "GUEST", "INR / month", "Commercial terms"),
  f("annualLeasePrice", "Annual lease price", "UNIT", "number", undefined, "REGISTERED", "INR / year", "Commercial terms"),
  f("priceBasis", "Price basis", "UNIT", "select", ["Total", "Per sq ft", "Per month", "Per year", "Per seat", "Per desk"], "GUEST", undefined, "Commercial terms"),
  f("securityDeposit", "Security deposit", "UNIT", "number", undefined, "REGISTERED", "INR", "Commercial terms"),
  f("leaseTermMonths", "Lease term", "UNIT", "number", undefined, "REGISTERED", "months", "Commercial terms"),
  f("lockInMonths", "Lock-in period", "UNIT", "number", undefined, "PREMIUM", "months", "Commercial terms"),
  f("rentEscalationPercent", "Annual rent escalation", "UNIT", "number", undefined, "PREMIUM", "%", "Commercial terms"),
];

const commercialSubtypeFields: Record<string, PropertyFieldDefinition[]> = {
  OFFICE_SPACES: [
    f("officeBuildingGrade", "Building grade", "PROJECT", "select", ["A", "A+", "B", "Other"]),
    f("floorPlateArea", "Floor-plate area", "PROJECT", "number", undefined, "REGISTERED", "sq ft"),
    f("cabinCount", "Cabins", "UNIT", "number"), f("conferenceRoomCount", "Conference rooms", "UNIT", "number"),
    f("receptionArea", "Reception area", "UNIT", "boolean"), f("serverRoom", "Dedicated server room", "UNIT", "boolean"),
    f("fitoutGrade", "Fit-out grade", "UNIT", "select", ["Shell", "Standard", "Premium"]),
    f("officeOccupancyCertificate", "Occupancy certificate", "PROJECT", "select", ["Available", "Applied", "Not available"]),
  ],
  IT_PARKS: [
    f("itParkGrade", "IT park grade", "PROJECT", "select", ["A", "A+", "SEZ", "Other"]),
    f("raisedFlooring", "Raised flooring", "UNIT", "boolean"), f("powerRedundancy", "Power redundancy", "PROJECT", "text"),
    f("fiberProviders", "Fiber providers", "PROJECT", "textarea"), f("dataCenterReady", "Data-centre ready", "UNIT", "boolean"),
    f("parkingRatio", "Parking ratio", "PROJECT", "text"), f("itParkCertification", "Campus certifications", "PROJECT", "textarea"),
    f("itParkTenantProfile", "Target tenant profile", "PROJECT", "textarea"),
  ],
  RETAIL_SHOPS: [
    f("shopFrontWidth", "Shop-front width", "UNIT", "number", undefined, "REGISTERED", "ft"),
    f("shopFootfallBand", "Nearby footfall", "PROJECT", "select", ["Low", "Medium", "High", "Not measured"]),
    f("anchorTenantDistance", "Distance to anchor tenant", "UNIT", "number", undefined, "PREMIUM", "m"),
    f("shopSignageRights", "Signage rights", "UNIT", "boolean"), f("foodUsePermitted", "Food use permitted", "UNIT", "boolean"),
    f("shopExhaustAvailable", "Exhaust provision", "UNIT", "boolean"), f("shopPosition", "Shop position", "UNIT", "select", ["Corner", "Inline", "Atrium", "Street-facing"]),
    f("shopOperatingHours", "Operating hours", "PROJECT", "text"),
  ],
  SHOPPING_MALLS: [
    f("mallLeasableArea", "Gross leasable area", "PROJECT", "number", undefined, "REGISTERED", "sq ft"),
    f("mallAnchorCount", "Anchor tenants", "PROJECT", "number"), f("mallOccupancyPercent", "Occupancy", "PROJECT", "number", undefined, "PREMIUM", "%"),
    f("mallMonthlyFootfall", "Monthly footfall", "PROJECT", "number", undefined, "PREMIUM"), f("mallEscalators", "Escalators", "PROJECT", "number"),
    f("mallLoadingDocks", "Loading docks", "PROJECT", "number"), f("mallOperatingHours", "Operating hours", "PROJECT", "text"),
    f("mallCommonAreaCharge", "Common-area charge basis", "PROJECT", "text"),
  ],
  SHOWROOMS: [
    f("showroomDisplayFrontage", "Display frontage", "UNIT", "number", undefined, "REGISTERED", "ft"),
    f("showroomDoubleHeight", "Double-height space", "UNIT", "boolean"), f("showroomRoadVisibility", "Road visibility", "UNIT", "select", ["High", "Medium", "Low"]),
    f("serviceBayCount", "Service bays", "UNIT", "number"), f("showroomSignageRights", "Signage rights", "UNIT", "boolean"),
    f("vehicleDisplayCapacity", "Vehicle display capacity", "UNIT", "number"), f("showroomLoadingAccess", "Loading access", "UNIT", "boolean"),
    f("showroomPowerCapacity", "Power capacity", "UNIT", "number", undefined, "REGISTERED", "kW"),
  ],
  BUSINESS_PARKS: [
    f("businessParkCampusArea", "Campus area", "PROJECT", "number", undefined, "GUEST", "acres"),
    f("businessParkFloorPlates", "Floor plates", "PROJECT", "number"), f("businessParkGrade", "Building grade", "PROJECT", "select", ["A", "A+", "B", "Other"]),
    f("meetingRoomCount", "Shared meeting rooms", "PROJECT", "number"), f("shuttleConnectivity", "Shuttle connectivity", "PROJECT", "boolean"),
    f("cafeteriaCapacity", "Cafeteria capacity", "PROJECT", "number"), f("conferenceCentre", "Conference centre", "PROJECT", "boolean"),
    f("businessParkEnergyRating", "Energy certification", "PROJECT", "text"),
  ],
  CO_WORKING: [
    f("coworkingSeatCount", "Total seats", "PROJECT", "number", undefined, "GUEST"),
    f("dedicatedDeskCount", "Dedicated desks", "UNIT", "number"), f("privateOfficeCount", "Private offices", "UNIT", "number"),
    f("meetingRoomHours", "Meeting-room hours included", "UNIT", "number", undefined, "REGISTERED", "hours / month"),
    f("hotDeskAccess", "Hot-desk access", "UNIT", "boolean"), f("internetSpeedMbps", "Internet speed", "PROJECT", "number", undefined, "REGISTERED", "Mbps"),
    f("accessHours", "Member access hours", "PROJECT", "text"), f("coworkingCommunityEvents", "Community events", "PROJECT", "boolean"),
  ],
  FOOD_COURTS: [
    f("foodCourtSeatCount", "Dedicated seating capacity", "PROJECT", "number"),
    f("exhaustDuct", "Commercial exhaust duct", "UNIT", "boolean"), f("greaseTrap", "Grease trap", "UNIT", "boolean"),
    f("gasPipeline", "Gas pipeline", "UNIT", "boolean"), f("foodCourtPosition", "Position", "UNIT", "select", ["Food court", "High street", "Drive-through"]),
    f("deliveryPickupZone", "Delivery pickup zone", "PROJECT", "boolean"), f("foodCourtOperatingHours", "Operating hours", "PROJECT", "text"),
  ],
  COMMERCIAL_FLOORS: [
    f("commercialFloorArea", "Floor area", "PROJECT", "number", undefined, "GUEST", "sq ft"),
    f("floorPlateShape", "Floor-plate layout", "PROJECT", "select", ["Open", "L-shaped", "Multiple units", "Other"]),
    f("divisibleUnitCount", "Divisible units", "PROJECT", "number"), f("liftLobbyAccess", "Lift-lobby access", "UNIT", "boolean"),
    f("serviceCore", "Service core", "PROJECT", "textarea"), f("ceilingHeight", "Clear ceiling height", "UNIT", "number", undefined, "REGISTERED", "ft"),
    f("tenantFitoutPeriodDays", "Tenant fit-out period", "UNIT", "number", undefined, "REGISTERED", "days"),
  ],
  COMMERCIAL_BUILDINGS: [
    f("commercialBuildingArea", "Total building area", "PROJECT", "number", undefined, "GUEST", "sq ft"),
    f("commercialBuildingFloors", "Number of floors", "PROJECT", "number"), f("tenantCapacity", "Tenant capacity", "PROJECT", "number"),
    f("liftCount", "Passenger lifts", "PROJECT", "number"), f("commercialFireNoc", "Fire NOC status", "PROJECT", "select", ["Available", "Applied", "Not available"]),
    f("commercialBuildingGrade", "Building grade", "PROJECT", "select", ["A", "A+", "B", "Other"]), f("loadingDockCount", "Loading docks", "PROJECT", "number"),
  ],
};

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
  { id: "COMMERCIAL", label: "Commercial", projectType: "COMMERCIAL", subcategories: commercialSubtypes.map(([id, label]) => ({ id, label, minProjectPhotos: 3, minUnitPhotos: 5, fields: [...commercialFields, ...(commercialSubtypeFields[id] ?? [])] })) },
  ...EXTENDED_PROPERTY_CATEGORIES,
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
  // Project-wide shared facts (the first 14 definitions above are retained
  // for compatibility with existing drafts and older clients).
  f("developmentModel", "Development model", "PROJECT", "select", ["New development", "Ready property", "Phased development", "Redevelopment"], "GUEST", undefined, "Project identity"),
  f("developerLegalName", "Listed company / legal entity", "PROJECT", "text", undefined, "GUEST", undefined, "Project identity"),
  f("landParcelCount", "Number of land parcels", "PROJECT", "number", undefined, "REGISTERED", undefined, "Project scale"),
  f("siteAreaSqm", "Site area", "PROJECT", "number", undefined, "REGISTERED", "sq m", "Project scale"),
  f("planningZone", "Planning zone / land-use zone", "PROJECT", "text", undefined, "REGISTERED", undefined, "Land & approvals"),
  f("landTitleType", "Land title type", "PROJECT", "select", ["Freehold", "Leasehold", "Authority allotment", "Other"], "REGISTERED", undefined, "Land & approvals"),
  f("titleClearanceStatus", "Title clearance status", "PROJECT", "select", ["Verified", "In review", "Not provided"], "REGISTERED", undefined, "Land & approvals"),
  f("encumbranceStatus", "Encumbrance disclosure", "PROJECT", "select", ["Clear", "Disclosed", "Under review", "Not provided"], "REGISTERED", undefined, "Land & approvals"),
  f("environmentalClearance", "Environmental clearance", "PROJECT", "select", ["Approved", "Not required", "Applied", "Not available"], "REGISTERED", undefined, "Land & approvals"),
  f("fireNocStatus", "Fire NOC status", "PROJECT", "select", ["Available", "Applied", "Not available", "Not applicable"], "REGISTERED", undefined, "Land & approvals"),
  f("buildingPlanApprovalStatus", "Building-plan approval", "PROJECT", "select", ["Approved", "Applied", "Not available", "Not applicable"], "REGISTERED", undefined, "Land & approvals"),
  f("approvalReference", "Approval reference", "PROJECT", "text", undefined, "PREMIUM", undefined, "Land & approvals"),
  f("handoverPhases", "Handover phases / schedule", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Project timeline"),
  f("soldUnitCount", "Units already sold / allotted", "PROJECT", "number", undefined, "GUEST", undefined, "Availability"),
  f("availableUnitCount", "Units currently available", "PROJECT", "number", undefined, "GUEST", undefined, "Availability"),
  f("occupancyCertificateStatus", "Occupancy certificate", "PROJECT", "select", ["Available", "Applied", "Not available", "Not applicable"], "REGISTERED", undefined, "Land & approvals"),
  f("waterSource", "Water source", "PROJECT", "textarea", undefined, "GUEST", undefined, "Infrastructure"),
  f("sewageTreatment", "Sewage / wastewater treatment", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Infrastructure"),
  f("solidWasteManagement", "Solid-waste management", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Infrastructure"),
  f("renewableEnergyPlan", "Renewable-energy provision", "PROJECT", "textarea", undefined, "REGISTERED", undefined, "Infrastructure"),
  f("roadAccess", "Road access / approach", "PROJECT", "textarea", undefined, "GUEST", undefined, "Location & connectivity"),
  f("nearestAirportDistance", "Nearest airport distance", "PROJECT", "number", undefined, "REGISTERED", "km", "Location & connectivity"),
  f("nearestRailDistance", "Nearest railway station distance", "PROJECT", "number", undefined, "REGISTERED", "km", "Location & connectivity"),
  f("nearestHospitalDistance", "Nearest hospital distance", "PROJECT", "number", undefined, "REGISTERED", "km", "Location & connectivity"),
  f("nearestSchoolDistance", "Nearest school distance", "PROJECT", "number", undefined, "REGISTERED", "km", "Location & connectivity"),
  f("estimatedMaintenance", "Estimated maintenance charges", "PROJECT", "number", undefined, "REGISTERED", "INR / month", "Pricing"),
  f("comparativeRate", "Verified locality comparison rate", "PROJECT", "number", undefined, "PREMIUM", "INR / sq ft", "Truvi intelligence"),
  f("rentalYieldEstimate", "Verified rental-yield estimate", "PROJECT", "number", undefined, "PREMIUM", "%", "Truvi intelligence"),
  f("priceTrendSummary", "Verified price-trend summary", "PROJECT", "textarea", undefined, "PREMIUM", undefined, "Truvi intelligence"),
  f("buyerDemandSignal", "Verified buyer-demand signal", "PROJECT", "select", ["Low", "Moderate", "High"], "PREMIUM", undefined, "Truvi intelligence"),
  // Twenty shared inventory facts apply to a plot, apartment, commercial bay,
  // or other individually listed space. Existing first-class unit columns
  // remain authoritative for number/status/price/area where both are present.
  f("inventoryKind", "Inventory kind", "UNIT", "select", ["Plot", "Apartment", "Villa", "Office", "Shop", "Other"], "GUEST", undefined, "Unit identity"),
  f("inventoryStatus", "Availability status", "UNIT", "select", ["Available", "Reserved", "Sold", "Leased", "Blocked"], "GUEST", undefined, "Unit identity"),
  f("transactionType", "Sale / rent / lease", "UNIT", "select", ["Sale", "Rent", "Lease"], "GUEST", undefined, "Transaction terms"),
  f("askingPrice", "Asking price", "UNIT", "number", undefined, "GUEST", "INR", "Transaction terms"),
  f("pricePerSqft", "Price per square foot", "UNIT", "number", undefined, "REGISTERED", "INR / sq ft", "Transaction terms"),
  f("unitPriceBasis", "Price basis", "UNIT", "select", ["Total", "Per sq ft", "Per month", "Per year"], "GUEST", undefined, "Transaction terms"),
  f("carpetArea", "Carpet area", "UNIT", "number", undefined, "GUEST", "sq ft", "Unit size"),
  f("builtUpArea", "Built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft", "Unit size"),
  f("superBuiltUpArea", "Super built-up area", "UNIT", "number", undefined, "REGISTERED", "sq ft", "Unit size"),
  f("plotArea", "Plot area", "UNIT", "number", undefined, "GUEST", "sq ft", "Unit size"),
  f("bedrooms", "Bedrooms", "UNIT", "number", undefined, "GUEST", undefined, "Room layout"),
  f("bathrooms", "Bathrooms", "UNIT", "number", undefined, "GUEST", undefined, "Room layout"),
  f("unitFloor", "Floor number", "UNIT", "number", undefined, "GUEST", undefined, "Unit position"),
  f("unitTotalFloors", "Total floors in building", "UNIT", "number", undefined, "REGISTERED", undefined, "Unit position"),
  f("unitFacing", "Unit facing", "UNIT", "text", undefined, "REGISTERED", undefined, "Unit position"),
  f("parkingSpaces", "Parking spaces", "UNIT", "number", undefined, "REGISTERED", undefined, "Unit features"),
  f("unitFurnishing", "Furnishing", "UNIT", "select", ["Unfurnished", "Semi-furnished", "Furnished", "Warm shell", "Bare shell"], "REGISTERED", undefined, "Unit features"),
  f("unitPossessionDate", "Unit possession date", "UNIT", "date", undefined, "GUEST", undefined, "Unit timeline"),
  f("availableFrom", "Available from", "UNIT", "date", undefined, "GUEST", undefined, "Unit timeline"),
  f("unitNotes", "Unit-specific notes", "UNIT", "textarea", undefined, "REGISTERED", undefined, "Unit features"),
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

/** Commercial amenity catalogue from the shared property requirements. */
export const COMMERCIAL_AMENITIES: PropertyAmenityDefinition[] = [
  ["highSpeedInternet", "High-speed internet", "Connectivity"], ["fiberRedundancy", "Redundant fiber providers", "Connectivity"],
  ["telecomDucting", "Telecom ducting", "Connectivity"], ["mobileCoverage", "Indoor mobile coverage", "Connectivity"],
  ["24x7Access", "24×7 access", "Operations"], ["centralAirConditioning", "Central air conditioning", "Building services"],
  ["individualClimateControl", "Individual climate control", "Building services"], ["powerBackup", "Power backup", "Building services"],
  ["dualPowerFeed", "Dual power feed", "Building services"], ["highPowerLoad", "High sanctioned power load", "Building services"],
  ["passengerLifts", "Passenger lifts", "Building services"], ["serviceLifts", "Service lifts", "Building services"],
  ["freightElevator", "Freight elevator", "Building services"], ["loadingDock", "Loading dock", "Building services"],
  ["loadingBay", "Loading bay", "Building services"], ["basementParking", "Basement parking", "Parking"],
  ["visitorParking", "Visitor parking", "Parking"], ["reservedParking", "Reserved parking", "Parking"],
  ["evCharging", "EV charging", "Parking"], ["bicycleParking", "Bicycle parking", "Parking"],
  ["fireAlarm", "Fire alarm system", "Safety"], ["sprinklerSystem", "Automatic sprinklers", "Safety"],
  ["fireHydrant", "Fire hydrant / hose reel", "Safety"], ["smokeExtraction", "Smoke extraction", "Safety"],
  ["fireEscape", "Fire escape stairs", "Safety"], ["cctv", "CCTV surveillance", "Safety"],
  ["accessControl", "Access control", "Safety"], ["securityDesk", "Security desk", "Safety"],
  ["visitorManagement", "Visitor management", "Safety"], ["earthquakeCompliance", "Seismic compliance", "Safety"],
  ["reception", "Reception / lobby", "Shared facilities"], ["businessLounge", "Business lounge", "Shared facilities"],
  ["meetingRooms", "Meeting rooms", "Shared facilities"], ["conferenceCentre", "Conference centre", "Shared facilities"],
  ["trainingRooms", "Training rooms", "Shared facilities"], ["cafeteria", "Cafeteria", "Shared facilities"],
  ["foodCourt", "Food court", "Shared facilities"], ["retailServices", "On-site retail services", "Shared facilities"],
  ["fitnessCentre", "Fitness centre", "Shared facilities"], ["showerFacilities", "Shower / changing facilities", "Shared facilities"],
  ["housekeeping", "Housekeeping", "Operations"], ["facilityManagement", "Facility management", "Operations"],
  ["wasteManagement", "Waste management", "Operations"], ["waterTreatment", "Water treatment plant", "Operations"],
  ["rainwaterHarvesting", "Rainwater harvesting", "Sustainability"], ["solarPower", "Solar power", "Sustainability"],
  ["greenBuildingCertification", "Green-building certification", "Sustainability"], ["landscapedCampus", "Landscaped campus", "Outdoor"],
  ["shuttleService", "Shuttle service", "Connectivity"], ["publicTransportAccess", "Public-transport access", "Connectivity"],
].map(([id, label, group]) => ({
  id: String(id), label: String(label), group: String(group),
  statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"],
}));

export const PROPERTY_ACCESS_TIERS: PropertyCatalog["accessTiers"] = [
  { id: "GUEST", label: "Guest", description: "Public project facts, location, basic price and availability." },
  { id: "REGISTERED", label: "Free account", description: "Expanded legal, unit, delivery and amenity facts after sign-in." },
  { id: "PREMIUM", label: "Buyer Pro", description: "Premium project comparisons and investment insights for an active Buyer Pro subscription." },
];

export const PROPERTY_ACCESS_MATRIX: PropertyCatalog["accessMatrix"] = {
  GUEST: ["project identity", "location and connectivity", "starting price", "basic project scale", "availability", "public amenities"],
  REGISTERED: ["full project timeline", "legal and approval disclosures", "expanded unit specifications", "amenity delivery status", "commercial lease terms"],
  PREMIUM: ["verified locality comparisons", "verified investment and rental metrics", "extended transaction terms", "curated analytics and history"],
};

export const PROPERTY_MEDIA_GUIDELINES: PropertyMediaGuidelines = {
  projectPhotosMinimum: 3,
  maximumImagesPerGallery: 30,
  recommendedImagePixels: "1920 × 1080",
  minimumImagePixels: "1200 × 800",
  minimumImageWidth: 1200,
  minimumImageHeight: 800,
  imageMaxBytes: 10 * 1024 * 1024,
  brochureFormat: "PDF",
  brochureMaxBytes: 20 * 1024 * 1024,
  distinguishActualFromSample: true,
  generateCropVariants: true,
  detectDuplicatePhotos: true,
};

export const DEFAULT_PROPERTY_CATALOG: PropertyCatalog = {
  categories: PROPERTY_CATEGORIES,
  sharedFields: PROPERTY_SHARED_FIELDS,
  amenities: PROPERTY_AMENITIES,
  commercialAmenities: COMMERCIAL_AMENITIES,
  categoryAmenities: EXTENDED_CATEGORY_AMENITIES,
  accessTiers: PROPERTY_ACCESS_TIERS,
  accessMatrix: PROPERTY_ACCESS_MATRIX,
  mediaGuidelines: PROPERTY_MEDIA_GUIDELINES,
  amenityStatuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"],
};

const accessRank: Record<PropertyFieldAccessTier, number> = { GUEST: 0, REGISTERED: 1, PREMIUM: 2, INTERNAL: 99 };

// Preserve legacy IDs stored on existing project records while the catalogue
// presents detailed subtype names from the new category specifications.
const LEGACY_SUBCATEGORY_ALIASES: Record<string, string> = {
  INDUSTRIAL_SITE: "INDUSTRIAL_PLOTS",
  INSTITUTIONAL_SITE: "HOSPITALS",
  HOSPITALITY_PROPERTY: "HOTELS",
  LAND_PARCEL: "RAW_LAND",
  MIXED_USE_PROJECT: "MIXED_USE_TOWNSHIP",
  REDEVELOPMENT_PROJECT: "REDEVELOPMENT",
};

export function getSubcategory(categoryId?: string | null, subcategoryId?: string | null, catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG): PropertySubcategory | undefined {
  if (!categoryId || !subcategoryId) return undefined;
  const subcategories = catalog.categories.find((category) => category.id === categoryId)?.subcategories ?? [];
  return subcategories.find((subcategory) => subcategory.id === subcategoryId)
    ?? subcategories.find((subcategory) => subcategory.id === LEGACY_SUBCATEGORY_ALIASES[subcategoryId]);
}

export function resolvePropertyCategoryId(projectType?: string | null, subcategoryId?: string | null, catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG): string | undefined {
  if (subcategoryId) {
    const exact = catalog.categories.find((category) =>
      category.subcategories.some((subcategory) => subcategory.id === subcategoryId));
    if (exact) return exact.id;

    const legacyTarget = LEGACY_SUBCATEGORY_ALIASES[subcategoryId];
    if (legacyTarget) {
      const aliased = catalog.categories.find((category) =>
        category.subcategories.some((subcategory) => subcategory.id === legacyTarget));
      if (aliased) return aliased.id;
    }
  }
  if (projectType === "APARTMENT" || projectType === "VILLA" || projectType === "PLOTTED") return "RESIDENTIAL";
  return catalog.categories.find((category) => category.projectType === projectType)?.id;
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

/**
 * Validate category-specific facts on the server. A unit cannot write project
 * fields (or vice versa), unknown keys are rejected, and INTERNAL values can
 * only be written by admins. The catalogue argument is the database-backed
 * catalogue, so admin-created custom fields remain supported.
 */
export function validatePropertyDetailsForScope(
  value: unknown,
  categoryId: string | null | undefined,
  subcategoryId: string | null | undefined,
  scope: PropertyFieldScope,
  catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG,
  allowInternal = false,
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const base = validatePropertyDetails(value);
  if (!base.ok) return base;
  const allowed = new Set(allPropertyFields(categoryId, subcategoryId, catalog)
    .filter((field) => field.scope === scope && (allowInternal || field.access !== "INTERNAL"))
    .map((field) => field.key));
  const invalidKeys = Object.keys(base.value).filter((key) => !allowed.has(key));
  if (invalidKeys.length) {
    return {
      ok: false,
      error: `Unsupported or restricted ${scope.toLowerCase()} property field(s): ${invalidKeys.slice(0, 8).join(", ")}.`,
    };
  }
  return base;
}

export function allPropertyFields(categoryId?: string | null, subcategoryId?: string | null, catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG): PropertyFieldDefinition[] {
  const categoryFields = getSubcategory(categoryId, subcategoryId, catalog)?.fields ?? [];
  const all = [...catalog.sharedFields, ...categoryFields];
  return all.filter((field, index) => all.findIndex((candidate) => candidate.key === field.key && candidate.scope === field.scope) === index);
}

/** Unknown custom keys are deliberately private on public responses. */
export function filterPropertyDetails(
  value: unknown,
  categoryId: string | null | undefined,
  subcategoryId: string | null | undefined,
  viewerTier: PropertyAccessTier,
  catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG,
  scope: PropertyFieldScope = "PROJECT",
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const allowed = new Set(allPropertyFields(categoryId, subcategoryId, catalog)
    .filter((field) => field.scope === scope && accessRank[field.access] <= accessRank[viewerTier])
    .map((field) => field.key));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => allowed.has(key)));
}

export function validPropertyDetailKeys(categoryId?: string | null, subcategoryId?: string | null, catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG): Set<string> {
  return new Set(allPropertyFields(categoryId, subcategoryId, catalog).map((field) => field.key));
}

export function missingRequiredPropertyFields(
  details: unknown,
  categoryId?: string | null,
  subcategoryId?: string | null,
  scope?: PropertyFieldScope,
  catalog: PropertyCatalog = DEFAULT_PROPERTY_CATALOG,
): string[] {
  const values = details && typeof details === "object" && !Array.isArray(details)
    ? details as Record<string, unknown>
    : {};
  return allPropertyFields(categoryId, subcategoryId, catalog)
    .filter((field) => field.required && (!scope || field.scope === scope))
    .filter((field) => values[field.key] === undefined || values[field.key] === null || values[field.key] === "")
    .map((field) => field.label);
}
