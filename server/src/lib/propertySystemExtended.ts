import type { PropertyCategory, PropertyFieldDefinition } from "./propertySystem";

type Scope = "PROJECT" | "UNIT";
type Kind = "text" | "textarea" | "number" | "boolean" | "date" | "select";
type Access = "GUEST" | "REGISTERED" | "PREMIUM" | "INTERNAL";
type Spec = readonly [
  key: string,
  label: string,
  scope?: Scope,
  type?: Kind,
  access?: Access,
  unit?: string,
  group?: string,
  options?: string[],
  required?: boolean,
];

const field = (s: Spec): PropertyFieldDefinition => ({
  key: s[0],
  label: s[1],
  scope: s[2] ?? "UNIT",
  type: s[3] ?? "text",
  access: s[4] ?? "REGISTERED",
  unit: s[5],
  group: s[6] ?? "Property-specific details",
  options: s[7],
  required: s[8] ?? false,
});

function makeSubcategory(
  id: string,
  label: string,
  minProjectPhotos: number,
  minUnitPhotos: number,
  common: Spec[],
  specific: Spec[],
) {
  const seen = new Set<string>();
  const fields = [...common, ...specific].map(field).filter((item) => {
    const key = item.scope + ":" + item.key;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { id, label, minProjectPhotos, minUnitPhotos, fields };
}

function makeCategory(
  id: string,
  label: string,
  projectType: string,
  notes: string,
  common: Spec[],
  subcategories: Array<[string, string, number, number, Spec[]]>,
): PropertyCategory {
  return {
    id,
    label,
    projectType,
    notes,
    subcategories: subcategories.map(([subId, subLabel, projectPhotos, unitPhotos, fields]) =>
      makeSubcategory(subId, subLabel, projectPhotos, unitPhotos, common, fields)),
  };
}

const industrialCommon: Spec[] = [
  ["industrialZone", "Industrial zone / estate", "PROJECT", "text", "GUEST", undefined, "Industrial identity"],
  ["industrialAuthority", "Industrial development authority", "PROJECT", "text", "GUEST", undefined, "Industrial identity"],
  ["landUseClassification", "Approved land-use classification", "PROJECT", "select", "GUEST", undefined, "Land use", ["Industrial", "Warehousing", "Logistics", "IT / Technology", "SEZ", "Mixed industrial"]],
  ["permittedIndustrialActivity", "Permitted industrial activity", "PROJECT", "textarea", "REGISTERED", undefined, "Land use"],
  ["ownershipTenure", "Ownership / tenure", "PROJECT", "select", "GUEST", undefined, "Legal", ["Freehold", "Leasehold", "Authority allotment", "Sub-lease", "Other"]],
  ["industrialOperationalStatus", "Operational status", "PROJECT", "select", "GUEST", undefined, "Operations", ["Operational", "Under construction", "Ready to occupy", "Planned", "Temporarily closed"]],
  ["constructionCompletionPercent", "Construction completion", "PROJECT", "number", "REGISTERED", "%", "Construction"],
  ["industrialPowerLoad", "Sanctioned power load", "UNIT", "number", "REGISTERED", "kW", "Utilities"],
  ["industrialWaterSupply", "Water availability", "PROJECT", "select", "GUEST", undefined, "Utilities", ["Available", "Limited", "Planned", "Not available", "Unverified"]],
  ["industrialRoadWidth", "Approach road width", "UNIT", "number", "REGISTERED", "ft", "Connectivity"],
  ["truckAccess", "Heavy vehicle / truck access", "UNIT", "boolean", "GUEST", undefined, "Connectivity"],
  ["loadingFacilities", "Loading / unloading facilities", "UNIT", "textarea", "REGISTERED", undefined, "Logistics"],
  ["dockingFacilities", "Docking facilities", "UNIT", "boolean", "REGISTERED", undefined, "Logistics"],
  ["ceilingHeight", "Clear ceiling height", "UNIT", "number", "REGISTERED", "ft", "Building specifications"],
  ["floorLoadCapacity", "Floor load capacity", "UNIT", "number", "PREMIUM", "kN / sq m", "Building specifications"],
  ["industrialFireSafety", "Fire safety status", "PROJECT", "select", "REGISTERED", undefined, "Compliance", ["Compliant", "NOC available", "In progress", "Not available", "Not applicable", "Unverified"]],
  ["environmentalApprovalStatus", "Environmental approval status", "PROJECT", "select", "REGISTERED", undefined, "Compliance", ["Approved", "Applied", "Not required", "Not available", "Unverified"]],
  ["industrialTransactionType", "Sale / lease / rent / allotment", "UNIT", "select", "GUEST", undefined, "Commercial terms", ["Sale", "Lease", "Rent", "Allotment", "Sale or lease"]],
  ["industrialSalePrice", "Sale asking price", "UNIT", "number", "GUEST", "INR", "Commercial terms"],
  ["industrialLeaseRent", "Monthly lease / rent", "UNIT", "number", "GUEST", "INR / month", "Commercial terms"],
  ["industrialSecurityDeposit", "Security deposit", "UNIT", "number", "REGISTERED", "INR", "Commercial terms"],
  ["industrialAvailability", "Availability status", "UNIT", "select", "GUEST", undefined, "Availability", ["Available", "Reserved", "Booked", "Sold", "On hold", "Under negotiation", "Leased", "Occupied", "Not for sale", "Unverified"]],
  ["industrialAvailabilityUpdatedAt", "Last availability confirmation", "UNIT", "date", "GUEST", undefined, "Availability"],
  ["industrialVerificationStatus", "TRUVI verification status", "PROJECT", "select", "GUEST", undefined, "Verification", ["Unverified", "In review", "Verified", "Rejected", "Expired"]],
];

const industrialSubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["INDUSTRIAL_PLOTS", "Industrial Plots", 4, 4, [
    ["industrialPlotNumber", "Industrial plot number"], ["industrialPlotArea", "Plot area", "UNIT", "number", "GUEST", "sq ft"],
    ["industrialPlotLength", "Plot length", "UNIT", "number", "REGISTERED", "ft"], ["industrialPlotWidth", "Plot width", "UNIT", "number", "REGISTERED", "ft"],
    ["plotCornerPosition", "Corner plot", "UNIT", "boolean", "REGISTERED"], ["plotCoveragePermitted", "Permitted ground coverage", "PROJECT", "number", "REGISTERED", "%"],
    ["farFsiIndustrial", "FAR / FSI", "PROJECT", "number", "REGISTERED"], ["plotBoundaryWall", "Boundary wall", "UNIT", "boolean", "GUEST"],
  ]],
  ["INDUSTRIAL_SHEDS", "Industrial Sheds", 5, 5, [
    ["shedNumber", "Shed number"], ["shedArea", "Covered shed area", "UNIT", "number", "GUEST", "sq ft"],
    ["shedBuiltUpArea", "Built-up area", "UNIT", "number", "REGISTERED", "sq ft"], ["shedStructureType", "Structure type", "UNIT", "select", "REGISTERED", undefined, "Construction", ["PEB", "RCC", "Steel frame", "Other"]],
    ["craneProvision", "Overhead crane provision", "UNIT", "boolean", "REGISTERED"], ["craneCapacity", "Crane capacity", "UNIT", "number", "PREMIUM", "tonnes"],
    ["shedFloorFinish", "Floor finish", "UNIT", "text", "REGISTERED"], ["shedVentilation", "Ventilation system", "UNIT", "textarea", "REGISTERED"],
  ]],
  ["FACTORIES", "Factories", 6, 6, [
    ["factoryUnitNumber", "Factory unit number"], ["factoryProductionArea", "Production area", "UNIT", "number", "GUEST", "sq ft"],
    ["factoryOfficeArea", "Office area", "UNIT", "number", "REGISTERED", "sq ft"], ["factoryProductionCapacity", "Production capacity", "UNIT", "text", "PREMIUM"],
    ["factoryMachineryIncluded", "Machinery included", "UNIT", "boolean", "REGISTERED"], ["factoryEffluentTreatment", "Effluent treatment plant", "PROJECT", "boolean", "REGISTERED"],
    ["factoryGasPipeline", "Industrial gas pipeline", "UNIT", "boolean", "REGISTERED"], ["factoryLabourFacilities", "Worker facilities", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["WAREHOUSES", "Warehouses", 5, 5, [
    ["warehouseUnitNumber", "Warehouse unit number"], ["warehouseStorageArea", "Storage area", "UNIT", "number", "GUEST", "sq ft"],
    ["warehouseClearHeight", "Clear storage height", "UNIT", "number", "REGISTERED", "ft"], ["warehouseDockCount", "Dock doors", "UNIT", "number", "REGISTERED"],
    ["warehouseTruckTurningRadius", "Truck turning radius", "PROJECT", "number", "PREMIUM", "m"], ["warehouseFloorType", "Floor specification", "UNIT", "text", "REGISTERED"],
    ["warehouseRacking", "Racking system", "UNIT", "boolean", "REGISTERED"], ["warehouseTemperatureControl", "Temperature control", "UNIT", "boolean", "REGISTERED"],
  ]],
  ["LOGISTICS_PARKS", "Logistics Parks", 6, 5, [
    ["logisticsParkArea", "Park area", "PROJECT", "number", "GUEST", "acres"], ["logisticsUnitType", "Logistics unit type", "UNIT", "select", "GUEST", undefined, "Unit type", ["Warehouse", "Distribution centre", "Truck terminal", "Cold chain", "Cross-dock"]],
    ["logisticsTruckTerminals", "Truck terminal capacity", "PROJECT", "number", "REGISTERED"], ["logisticsCrossDock", "Cross-docking facility", "PROJECT", "boolean", "REGISTERED"],
    ["logisticsRailConnectivity", "Rail freight connectivity", "PROJECT", "boolean", "REGISTERED"], ["logisticsPortConnectivity", "Port connectivity", "PROJECT", "text", "PREMIUM"],
    ["logisticsFireCategory", "Fire category", "PROJECT", "text", "REGISTERED"], ["logisticsYardArea", "Truck yard area", "PROJECT", "number", "REGISTERED", "sq ft"],
  ]],
  ["IT_TECH_PARKS", "IT / Technology Parks", 5, 5, [
    ["itParkGrade", "IT park grade", "PROJECT", "select", "GUEST", undefined, "Campus", ["A", "A+", "SEZ", "Other"]],
    ["itOfficeArea", "Office leasable area", "UNIT", "number", "GUEST", "sq ft"], ["itDataCentreReady", "Data-centre ready", "UNIT", "boolean", "REGISTERED"],
    ["itFiberProviders", "Fibre providers", "PROJECT", "textarea", "REGISTERED"], ["itPowerRedundancy", "Power redundancy", "PROJECT", "textarea", "REGISTERED"],
    ["itRaisedFlooring", "Raised flooring", "UNIT", "boolean", "REGISTERED"], ["itParkingRatio", "Parking ratio", "PROJECT", "text", "PREMIUM"],
    ["itCertification", "Building / energy certification", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["SEZ", "Special Economic Zones", 6, 5, [
    ["sezNotificationNumber", "SEZ notification number", "PROJECT", "text", "REGISTERED"], ["sezSector", "Approved SEZ sector", "PROJECT", "text", "GUEST"],
    ["sezUnitApproval", "SEZ unit approval status", "UNIT", "select", "REGISTERED", undefined, "Approvals", ["Approved", "Applied", "Not applicable", "Unverified"]],
    ["sezCustomsFacility", "Customs / bonded facility", "PROJECT", "boolean", "REGISTERED"], ["sezExportInfrastructure", "Export infrastructure", "PROJECT", "textarea", "REGISTERED"],
    ["sezIncentiveReference", "Incentive / policy reference", "PROJECT", "text", "PREMIUM"], ["sezLandLeaseTerms", "SEZ land lease terms", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["MSME_UNITS", "MSME Industrial Units", 4, 4, [
    ["msmeClassification", "MSME classification", "UNIT", "select", "GUEST", undefined, "MSME", ["Micro", "Small", "Medium"]],
    ["msmeArea", "Usable unit area", "UNIT", "number", "GUEST", "sq ft"], ["msmeSharedUtilities", "Shared utility access", "PROJECT", "textarea", "REGISTERED"],
    ["msmeAllotmentAuthority", "Allotment authority", "PROJECT", "text", "REGISTERED"], ["msmePowerConnection", "Power connection type", "UNIT", "text", "REGISTERED"],
    ["msmeCommonFacilities", "Common facilities", "PROJECT", "textarea", "REGISTERED"], ["msmeExpansionOption", "Expansion option", "UNIT", "boolean", "PREMIUM"],
  ]],
  ["COLD_STORAGE", "Cold Storage", 5, 5, [
    ["coldStorageCapacity", "Storage capacity", "UNIT", "number", "GUEST", "MT"], ["coldStorageTemperature", "Temperature range", "UNIT", "text", "GUEST"],
    ["coldStorageChambers", "Number of chambers", "UNIT", "number", "REGISTERED"], ["coldStorageRefrigerant", "Refrigeration system", "PROJECT", "text", "REGISTERED"],
    ["coldStorageBackup", "Backup power", "PROJECT", "boolean", "REGISTERED"], ["coldStoragePreCooling", "Pre-cooling facility", "PROJECT", "boolean", "REGISTERED"],
    ["coldStorageCommodity", "Suitable commodities", "UNIT", "textarea", "REGISTERED"], ["coldStorageFoodSafety", "Food safety certification", "PROJECT", "text", "PREMIUM"],
  ]],
  ["MANUFACTURING_UNITS", "Manufacturing Units", 5, 5, [
    ["manufacturingUnitType", "Manufacturing unit type", "UNIT", "text", "GUEST"], ["manufacturingProductionArea", "Production area", "UNIT", "number", "GUEST", "sq ft"],
    ["manufacturingCapacity", "Rated production capacity", "UNIT", "text", "PREMIUM"], ["manufacturingPower", "Connected power load", "UNIT", "number", "REGISTERED", "kW"],
    ["manufacturingWater", "Process water capacity", "PROJECT", "text", "REGISTERED"], ["manufacturingWaste", "Waste / effluent permissions", "PROJECT", "textarea", "REGISTERED"],
    ["manufacturingAutomation", "Automation infrastructure", "UNIT", "textarea", "PREMIUM"], ["manufacturingEquipment", "Equipment included", "UNIT", "textarea", "REGISTERED"],
  ]],
];

const institutionalCommon: Spec[] = [
  ["institutionType", "Institution type", "PROJECT", "text", "GUEST", undefined, "Institution identity"],
  ["institutionOperator", "Managing institution / authority", "PROJECT", "text", "GUEST", undefined, "Institution identity"],
  ["institutionOwnership", "Ownership / tenure", "PROJECT", "select", "GUEST", undefined, "Ownership", ["Owned", "Leased", "Government allotment", "Trust / society", "Other"]],
  ["institutionOperationalStatus", "Operational status", "PROJECT", "select", "GUEST", undefined, "Operations", ["Operational", "Under construction", "Planned", "Temporarily closed"]],
  ["institutionTransactionType", "Sale / rent / lease / allotment", "UNIT", "select", "GUEST", undefined, "Transaction", ["Sale", "Rent", "Lease", "Allotment", "Not transferable"]],
  ["institutionBuiltUpArea", "Total built-up area", "PROJECT", "number", "GUEST", "sq ft", "Area"],
  ["institutionCarpetArea", "Carpet area", "UNIT", "number", "REGISTERED", "sq ft", "Area"],
  ["institutionCapacity", "Designed capacity", "PROJECT", "number", "GUEST", undefined, "Capacity"],
  ["institutionCurrentCapacity", "Current usable capacity", "PROJECT", "number", "REGISTERED", undefined, "Capacity"],
  ["institutionAccessibility", "Accessibility features", "PROJECT", "textarea", "REGISTERED", undefined, "Infrastructure"],
  ["institutionSanitation", "Sanitation facilities", "PROJECT", "textarea", "REGISTERED", undefined, "Infrastructure"],
  ["institutionFireSafety", "Fire safety / NOC status", "PROJECT", "select", "REGISTERED", undefined, "Compliance", ["Verified", "Available", "In progress", "Not available", "Not applicable"]],
  ["institutionApprovals", "Regulatory approvals summary", "PROJECT", "textarea", "GUEST", undefined, "Compliance"],
  ["institutionAvailability", "Asset availability", "UNIT", "select", "GUEST", undefined, "Availability", ["Available", "Reserved", "Leased", "Occupied", "Not for sale", "Unverified"]],
  ["institutionAvailabilityUpdated", "Last availability update", "UNIT", "date", "GUEST", undefined, "Availability"],
  ["institutionPrice", "Sale / lease asking price", "UNIT", "number", "GUEST", "INR", "Commercial terms"],
  ["institutionRent", "Monthly rent", "UNIT", "number", "GUEST", "INR / month", "Commercial terms"],
  ["institutionPriceBasis", "Price basis", "UNIT", "text", "REGISTERED", undefined, "Commercial terms"],
  ["institutionParking", "Parking capacity", "PROJECT", "text", "REGISTERED", undefined, "Infrastructure"],
];

const institutionalSubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["HOSPITALS", "Hospitals", 8, 6, [
    ["hospitalBeds", "Number of beds", "PROJECT", "number", "GUEST"], ["hospitalICUBeds", "ICU beds", "PROJECT", "number", "REGISTERED"],
    ["hospitalOTs", "Operation theatres", "PROJECT", "number", "REGISTERED"], ["hospitalEmergency", "Emergency department", "PROJECT", "boolean", "GUEST"],
    ["hospitalMedicalGas", "Medical gas pipeline", "PROJECT", "boolean", "REGISTERED"], ["hospitalDiagnosticFacilities", "Diagnostic facilities", "PROJECT", "textarea", "REGISTERED"],
    ["hospitalSpecialities", "Clinical specialities offered", "PROJECT", "textarea", "GUEST"], ["hospitalAmbulanceAccess", "Ambulance access", "PROJECT", "boolean", "GUEST"],
  ]],
  ["MEDICAL_COLLEGES", "Medical Colleges", 8, 6, [
    ["medicalCollegeSeats", "Approved annual intake", "PROJECT", "number", "REGISTERED"], ["medicalCollegeBeds", "Attached teaching hospital beds", "PROJECT", "number", "GUEST"],
    ["medicalCollegeLabs", "Laboratories", "PROJECT", "number", "REGISTERED"], ["medicalCollegeHostelCapacity", "Hostel capacity", "PROJECT", "number", "REGISTERED"],
    ["medicalCollegeLibrary", "Library area", "PROJECT", "number", "PREMIUM", "sq ft"], ["medicalCollegeRecognition", "Recognition / affiliation", "PROJECT", "text", "GUEST"],
  ]],
  ["SCHOOLS", "Schools", 5, 4, [
    ["schoolBoard", "Education board", "PROJECT", "select", "GUEST", undefined, "Education", ["CBSE", "CISCE", "State Board", "IB", "Cambridge", "Other"]],
    ["schoolClassrooms", "Number of classrooms", "PROJECT", "number", "GUEST"], ["schoolLabs", "Laboratories", "PROJECT", "number", "REGISTERED"],
    ["schoolSportsArea", "Sports area", "PROJECT", "number", "REGISTERED", "sq ft"], ["schoolTransportBay", "School transport bay", "PROJECT", "boolean", "REGISTERED"],
    ["schoolCapacity", "Student capacity", "PROJECT", "number", "GUEST"],
  ]],
  ["UNIVERSITIES", "Universities", 7, 6, [
    ["universityCampusArea", "Campus area", "PROJECT", "number", "GUEST", "acres"], ["universityAcademicBlocks", "Academic blocks", "PROJECT", "number", "REGISTERED"],
    ["universityHostelCapacity", "Hostel capacity", "PROJECT", "number", "REGISTERED"], ["universityResearchFacilities", "Research facilities", "PROJECT", "textarea", "REGISTERED"],
    ["universitySportsFacilities", "Sports facilities", "PROJECT", "textarea", "GUEST"], ["universityRecognition", "Recognition / affiliation", "PROJECT", "text", "GUEST"],
  ]],
  ["COLLEGES", "Colleges", 6, 5, [
    ["collegeAcademicDepartments", "Academic departments", "PROJECT", "textarea", "GUEST"], ["collegeClassrooms", "Classrooms", "PROJECT", "number", "GUEST"],
    ["collegeLabs", "Laboratories", "PROJECT", "number", "REGISTERED"], ["collegeLibraryArea", "Library area", "PROJECT", "number", "REGISTERED", "sq ft"],
    ["collegeHostel", "Hostel facility", "PROJECT", "boolean", "REGISTERED"], ["collegeAffiliation", "University affiliation", "PROJECT", "text", "GUEST"],
  ]],
  ["TRAINING_INSTITUTES", "Training Institutes", 4, 4, [
    ["trainingRoomCount", "Training rooms", "PROJECT", "number", "GUEST"], ["trainingWorkshopArea", "Workshop area", "PROJECT", "number", "REGISTERED", "sq ft"],
    ["trainingLabCount", "Practical labs", "PROJECT", "number", "REGISTERED"], ["trainingSeatCapacity", "Training-seat capacity", "PROJECT", "number", "GUEST"],
    ["trainingAccreditation", "Accreditation / affiliation", "PROJECT", "text", "REGISTERED"], ["trainingEquipment", "Training equipment", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["RESEARCH_CENTRES", "Research Centres", 7, 6, [
    ["researchLabArea", "Research laboratory area", "PROJECT", "number", "GUEST", "sq ft"], ["researchLabTypes", "Laboratory types", "PROJECT", "textarea", "REGISTERED"],
    ["researchUtilities", "Specialist utilities", "PROJECT", "textarea", "REGISTERED"], ["researchCleanRoom", "Clean-room facility", "PROJECT", "boolean", "REGISTERED"],
    ["researchSafety", "Special safety infrastructure", "PROJECT", "textarea", "REGISTERED"], ["researchEquipment", "Equipment infrastructure", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["GOVERNMENT_BUILDINGS", "Government Buildings", 6, 4, [
    ["governmentDepartment", "Government department", "PROJECT", "text", "GUEST"], ["governmentBuildingUse", "Building use", "PROJECT", "text", "GUEST"],
    ["governmentPublicAccess", "Public access", "PROJECT", "select", "REGISTERED", undefined, "Operations", ["Public", "Controlled", "Restricted"]],
    ["governmentSecurity", "Security requirements", "PROJECT", "textarea", "INTERNAL"], ["governmentAllotment", "Allotment / transfer authority", "PROJECT", "text", "REGISTERED"],
    ["governmentAccessibility", "Universal access compliance", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["SPORTS_ACADEMIES", "Sports Academies", 7, 6, [
    ["sportsTypes", "Sports disciplines", "PROJECT", "textarea", "GUEST"], ["sportsGrounds", "Outdoor grounds", "PROJECT", "number", "REGISTERED"],
    ["sportsIndoorCourts", "Indoor courts", "PROJECT", "number", "REGISTERED"], ["sportsSpectatorCapacity", "Spectator capacity", "PROJECT", "number", "GUEST"],
    ["sportsTrainingFacilities", "Training facilities", "PROJECT", "textarea", "REGISTERED"], ["sportsLighting", "Competition lighting", "PROJECT", "boolean", "REGISTERED"],
  ]],
  ["RELIGIOUS_INSTITUTIONS", "Religious Institutions", 6, 5, [
    ["religiousFacilityType", "Facility type", "PROJECT", "select", "GUEST", undefined, "Facility", ["Temple", "Mosque", "Church", "Gurudwara", "Monastery", "Other"]],
    ["religiousHallCapacity", "Assembly hall capacity", "PROJECT", "number", "GUEST"], ["religiousCampusArea", "Campus area", "PROJECT", "number", "REGISTERED", "acres"],
    ["religiousCommunityFacilities", "Community facilities", "PROJECT", "textarea", "REGISTERED"], ["religiousHeritageStatus", "Heritage status", "PROJECT", "text", "REGISTERED"],
    ["religiousPublicAccess", "Public access / visiting rules", "PROJECT", "textarea", "GUEST"],
  ]],
];

const hospitalityCommon: Spec[] = [
  ["hospitalityOperator", "Hospitality operator", "PROJECT", "text", "GUEST", undefined, "Operator & brand"],
  ["hospitalityBrand", "Hospitality brand", "PROJECT", "text", "GUEST", undefined, "Operator & brand"],
  ["hotelClassification", "Star / classification rating", "PROJECT", "select", "GUEST", undefined, "Property profile", ["Unrated", "3-star", "4-star", "5-star", "5-star deluxe", "Boutique", "Other"]],
  ["hospitalityOperatingStatus", "Operating status", "PROJECT", "select", "GUEST", undefined, "Operations", ["Operational", "Pre-opening", "Under renovation", "Planned", "Temporarily closed"]],
  ["hospitalityOwnership", "Ownership / tenure model", "PROJECT", "select", "GUEST", undefined, "Ownership", ["Owned", "Leased", "Managed", "Franchise", "Joint venture", "Other"]],
  ["hospitalityAssetType", "Property / operating asset type", "UNIT", "text", "GUEST", undefined, "Asset type"],
  ["hospitalityAccommodationCapacity", "Accommodation capacity", "PROJECT", "number", "GUEST", "keys / units", "Capacity"],
  ["hospitalityBeds", "Total bed capacity", "PROJECT", "number", "REGISTERED", "beds", "Capacity"],
  ["hospitalityOccupancyRate", "Verified occupancy rate", "PROJECT", "number", "PREMIUM", "%", "Operating intelligence"],
  ["hospitalityNightlyTariff", "Nightly tariff", "UNIT", "number", "GUEST", "INR / night", "Pricing"],
  ["hospitalityMonthlyRental", "Monthly rental", "UNIT", "number", "GUEST", "INR / month", "Pricing"],
  ["hospitalityAnnualRental", "Annual rental", "UNIT", "number", "REGISTERED", "INR / year", "Pricing"],
  ["hospitalitySalePrice", "Sale asking price", "UNIT", "number", "GUEST", "INR", "Pricing"],
  ["hospitalityManagementModel", "Management / revenue model", "PROJECT", "select", "REGISTERED", undefined, "Commercial model", ["Owner-operated", "Third-party managed", "Franchise", "Revenue share", "Lease", "Other"]],
  ["hospitalityOperatorAgreement", "Operator agreement status", "PROJECT", "select", "REGISTERED", undefined, "Agreements", ["Active", "Under negotiation", "Expired", "Not available", "Unverified"]],
  ["hospitalityRevenueShare", "Revenue-sharing model", "PROJECT", "textarea", "PREMIUM", undefined, "Operating intelligence"],
  ["hospitalityAvailability", "Asset availability", "UNIT", "select", "GUEST", undefined, "Availability", ["Available", "Reserved", "Booked", "Sold", "Leased", "Occupied", "Not for sale", "Unverified"]],
  ["hospitalityLastAvailabilityUpdate", "Last availability update", "UNIT", "date", "GUEST", undefined, "Availability"],
];

const hospitalitySubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["HOTELS", "Hotels", 10, 7, [
    ["hotelRoomCategory", "Room category", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Standard", "Deluxe", "Executive", "Suite", "Presidential"]],
    ["hotelRoomSize", "Room size", "UNIT", "number", "GUEST", "sq ft"], ["hotelRoomOccupancy", "Maximum occupancy", "UNIT", "number", "GUEST", "guests"],
    ["hotelRoomBeds", "Beds per room", "UNIT", "number", "REGISTERED"], ["hotelAmenities", "Room amenities", "UNIT", "textarea", "REGISTERED"],
    ["hotelConferenceCapacity", "Conference capacity", "PROJECT", "number", "REGISTERED"], ["hotelFnbOutlets", "Food and beverage outlets", "PROJECT", "number", "REGISTERED"],
    ["hotelParkingCapacity", "Vehicle parking capacity", "PROJECT", "number", "GUEST"],
  ]],
  ["RESORTS", "Resorts", 10, 8, [
    ["resortAccommodationType", "Accommodation type", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Room", "Cottage", "Villa", "Tent", "Suite"]],
    ["resortViewType", "View type", "UNIT", "select", "GUEST", undefined, "Room features", ["Mountain", "Lake", "River", "Forest", "Sea", "Garden", "Other"]],
    ["resortPrivatePool", "Private pool", "UNIT", "boolean", "GUEST"], ["resortOutdoorActivities", "Outdoor activities", "PROJECT", "textarea", "REGISTERED"],
    ["resortWellnessFacilities", "Wellness facilities", "PROJECT", "textarea", "REGISTERED"], ["resortEventCapacity", "Event capacity", "PROJECT", "number", "REGISTERED"],
    ["resortSeasonality", "Seasonality / operating months", "PROJECT", "text", "REGISTERED"],
  ]],
  ["HOLIDAY_HOMES", "Holiday Homes", 6, 6, [
    ["holidayHomeType", "Home type", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Apartment", "Cottage", "House", "Cabin", "Other"]],
    ["holidayBedrooms", "Bedrooms", "UNIT", "number", "GUEST"], ["holidayGuestCapacity", "Guest capacity", "UNIT", "number", "GUEST"],
    ["holidayKitchen", "Private kitchen", "UNIT", "boolean", "GUEST"], ["holidayHousekeeping", "Housekeeping", "PROJECT", "boolean", "REGISTERED"],
    ["holidayMinimumStay", "Minimum stay", "PROJECT", "text", "REGISTERED"], ["holidayOwnerUse", "Owner-use restrictions", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["SERVICED_APARTMENTS", "Serviced Apartments", 6, 5, [
    ["servicedApartmentType", "Apartment configuration", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Studio", "1 BHK", "2 BHK", "3 BHK", "Penthouse"]],
    ["servicedLivingArea", "Living area", "UNIT", "number", "REGISTERED", "sq ft"], ["servicedKitchen", "Kitchen", "UNIT", "boolean", "GUEST"],
    ["servicedLaundry", "In-unit laundry", "UNIT", "boolean", "REGISTERED"], ["servicedHousekeepingFrequency", "Housekeeping frequency", "PROJECT", "text", "REGISTERED"],
    ["servicedMonthlyRate", "Monthly service tariff", "UNIT", "number", "GUEST", "INR / month"],
  ]],
  ["BOUTIQUE_HOTELS", "Boutique Hotels", 8, 7, [
    ["boutiqueTheme", "Property theme / concept", "PROJECT", "textarea", "GUEST"], ["boutiqueRoomDesign", "Room design category", "UNIT", "text", "GUEST"],
    ["boutiqueRoomCount", "Total guest rooms", "PROJECT", "number", "GUEST"], ["boutiqueHeritageStatus", "Heritage / conservation status", "PROJECT", "text", "REGISTERED"],
    ["boutiqueExperience", "Guest experience features", "PROJECT", "textarea", "REGISTERED"], ["boutiqueDining", "Dining facilities", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["BUSINESS_HOTELS", "Business Hotels", 7, 6, [
    ["businessGuestRooms", "Business guest rooms", "PROJECT", "number", "GUEST"], ["businessExecutiveSuites", "Executive suites", "PROJECT", "number", "REGISTERED"],
    ["businessMeetingRooms", "Meeting rooms", "PROJECT", "number", "GUEST"], ["businessBoardroomCapacity", "Boardroom capacity", "PROJECT", "number", "REGISTERED"],
    ["businessAirportTransfer", "Airport transfer", "PROJECT", "boolean", "REGISTERED"], ["businessWorkspaces", "Business workspaces", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["CONVENTION_CENTRES", "Convention Centres", 8, 7, [
    ["conventionHallCount", "Convention halls", "PROJECT", "number", "GUEST"], ["conventionExhibitionArea", "Exhibition area", "PROJECT", "number", "GUEST", "sq ft"],
    ["conventionSeatingCapacity", "Seating capacity", "UNIT", "number", "GUEST"], ["conventionStageFacilities", "Stage / production facilities", "UNIT", "textarea", "REGISTERED"],
    ["conventionLoadingAccess", "Exhibition loading access", "PROJECT", "boolean", "REGISTERED"], ["conventionBreakoutRooms", "Breakout rooms", "PROJECT", "number", "REGISTERED"],
    ["conventionParking", "Event parking capacity", "PROJECT", "number", "GUEST"],
  ]],
  ["GUEST_HOUSES", "Guest Houses", 5, 4, [
    ["guestHouseRoomType", "Room type", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Single", "Double", "Family", "Suite", "Dormitory"]],
    ["guestHouseCapacity", "Guest capacity", "UNIT", "number", "GUEST"], ["guestHouseSharedFacilities", "Shared facilities", "PROJECT", "textarea", "REGISTERED"],
    ["guestHouseMealPlan", "Meal plan", "PROJECT", "select", "REGISTERED", undefined, "Services", ["Room only", "Breakfast", "Half board", "Full board"]],
    ["guestHouseCaretaker", "On-site caretaker", "PROJECT", "boolean", "REGISTERED"],
  ]],
  ["MANAGED_VILLAS", "Managed Villas", 8, 8, [
    ["managedVillaType", "Villa type", "UNIT", "select", "GUEST", undefined, "Accommodation", ["Independent", "Semi-detached", "Cluster", "Pool villa"]],
    ["managedVillaPlotArea", "Plot area", "UNIT", "number", "REGISTERED", "sq ft"], ["managedVillaBuiltUp", "Built-up area", "UNIT", "number", "GUEST", "sq ft"],
    ["managedVillaBeds", "Bedrooms", "UNIT", "number", "GUEST"], ["managedVillaPool", "Private pool", "UNIT", "boolean", "GUEST"],
    ["managedVillaOperator", "Villa management operator", "PROJECT", "text", "REGISTERED"], ["managedVillaOwnerUsage", "Owner usage entitlement", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["WELLNESS_RETREATS", "Wellness Retreats", 10, 8, [
    ["wellnessAccommodation", "Accommodation type", "UNIT", "text", "GUEST"], ["wellnessTreatmentRooms", "Treatment rooms", "PROJECT", "number", "REGISTERED"],
    ["wellnessProgrammeTypes", "Wellness programmes", "PROJECT", "textarea", "GUEST"], ["wellnessFacilities", "Wellness facilities", "PROJECT", "textarea", "REGISTERED"],
    ["wellnessMedicalSupport", "Medical support facilities", "PROJECT", "textarea", "REGISTERED"], ["wellnessNaturalSetting", "Natural setting / landscape", "PROJECT", "textarea", "GUEST"],
    ["wellnessStayPackages", "Stay / programme packages", "PROJECT", "textarea", "PREMIUM"],
  ]],
];

const landCommon: Spec[] = [
  ["parcelReference", "Parcel ID / property reference", "UNIT", "text", "GUEST", undefined, "Parcel identity"],
  ["khasraGataNumber", "Khasra / Gata number", "UNIT", "text", "REGISTERED", undefined, "Parcel identity"],
  ["surveyNumber", "Survey number", "UNIT", "text", "REGISTERED", undefined, "Parcel identity"],
  ["landTotalArea", "Total land area", "UNIT", "number", "GUEST", "acres", "Area & measurement"],
  ["landAvailableArea", "Available land area", "UNIT", "number", "GUEST", "acres", "Area & measurement"],
  ["landAreaUnit", "Area measurement unit", "UNIT", "select", "GUEST", undefined, "Area & measurement", ["Sq ft", "Sq yd", "Sq m", "Acre", "Hectare", "Bigha", "Biswa", "Kanal", "Marla"]],
  ["landLength", "Land length", "UNIT", "number", "REGISTERED", "ft", "Area & measurement"],
  ["landWidth", "Land width", "UNIT", "number", "REGISTERED", "ft", "Area & measurement"],
  ["landUseClassification", "Land-use classification", "UNIT", "select", "GUEST", undefined, "Land use", ["Agricultural", "Residential", "Commercial", "Industrial", "Institutional", "Mixed", "Forest", "Other"]],
  ["landOwnershipType", "Ownership type", "UNIT", "select", "GUEST", undefined, "Ownership", ["Freehold", "Leasehold", "Joint ownership", "Authority allotment", "Other"]],
  ["landOwnerCount", "Number of owners", "UNIT", "number", "REGISTERED", undefined, "Ownership"],
  ["landTitleStatus", "Title verification status", "UNIT", "select", "GUEST", undefined, "Legal", ["Verified", "In review", "Not provided", "Disputed"]],
  ["landMutationStatus", "Mutation status", "UNIT", "select", "REGISTERED", undefined, "Legal", ["Completed", "Pending", "Not applicable", "Unverified"]],
  ["landRegistryStatus", "Registry status", "UNIT", "select", "REGISTERED", undefined, "Legal", ["Registered", "Pending", "Not applicable", "Unverified"]],
  ["landEncumbranceStatus", "Encumbrance status", "UNIT", "select", "GUEST", undefined, "Legal", ["Clear", "Disclosed", "Under review", "Not provided"]],
  ["landRoadAccess", "Road access", "UNIT", "select", "GUEST", undefined, "Access", ["Public road", "Private road", "Right of way", "No direct road", "Unverified"]],
  ["landRoadWidth", "Road width", "UNIT", "number", "REGISTERED", "ft", "Access"],
  ["landFrontage", "Frontage", "UNIT", "number", "REGISTERED", "ft", "Access"],
  ["landLevel", "Land level / contour", "UNIT", "select", "REGISTERED", undefined, "Terrain", ["Level", "Raised", "Low-lying", "Sloped", "Mixed"]],
  ["landSoilTerrain", "Soil / terrain details", "UNIT", "textarea", "REGISTERED", undefined, "Terrain"],
  ["landElectricity", "Electricity availability", "UNIT", "select", "GUEST", undefined, "Utilities", ["Available", "Nearby", "Planned", "Not available", "Unverified"]],
  ["landWater", "Water availability", "UNIT", "select", "GUEST", undefined, "Utilities", ["Available", "Borewell", "Canal", "Municipal", "Seasonal", "Not available"]],
  ["landNearbyInfrastructure", "Nearby infrastructure", "PROJECT", "textarea", "REGISTERED", undefined, "Connectivity"],
  ["landSaleRate", "Sale price per measurement unit", "UNIT", "number", "GUEST", "INR / unit", "Pricing"],
  ["landAskingPrice", "Total asking price", "UNIT", "number", "GUEST", "INR", "Pricing"],
  ["landNegotiable", "Price negotiable", "UNIT", "boolean", "GUEST", undefined, "Pricing"],
  ["landConversionStatus", "Land conversion status", "UNIT", "select", "GUEST", undefined, "Land use", ["Converted", "Conversion approved", "Applied", "Agricultural", "Not applicable", "Unverified"]],
  ["landAvailabilityStatus", "Availability status", "UNIT", "select", "GUEST", undefined, "Availability", ["Available", "Reserved", "Under negotiation", "Sold", "Leased", "Not for sale", "Unverified"]],
  ["landLastAvailabilityUpdate", "Last availability update", "UNIT", "date", "GUEST", undefined, "Availability"],
];

const landSubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["AGRICULTURAL_LAND", "Agricultural Land", 6, 5, [
    ["agriculturalLandType", "Agricultural land type", "UNIT", "select", "GUEST", undefined, "Agriculture", ["Crop land", "Orchard", "Plantation", "Fallow", "Irrigated"]],
    ["agriculturalIrrigation", "Irrigation source", "UNIT", "textarea", "GUEST"], ["agriculturalSoilType", "Soil type", "UNIT", "text", "REGISTERED"],
    ["agriculturalCropHistory", "Crop history", "UNIT", "textarea", "PREMIUM"], ["agriculturalRevenue", "Verified agricultural revenue", "UNIT", "number", "INTERNAL", "INR / year"],
    ["agriculturalAccess", "Tractor / machinery access", "UNIT", "boolean", "REGISTERED"], ["agriculturalWaterRights", "Water rights / allocation", "UNIT", "textarea", "REGISTERED"],
  ]],
  ["FARMHOUSE_LAND", "Farmhouse Land", 6, 5, [
    ["farmhouseLandArea", "Farmhouse plot area", "UNIT", "number", "GUEST", "sq yd"], ["farmhouseConstructionPermission", "Farmhouse construction permission", "UNIT", "select", "REGISTERED", undefined, "Approvals", ["Approved", "Restricted", "Applied", "Not verified"]],
    ["farmhousePermittedCoverage", "Permitted coverage", "UNIT", "number", "REGISTERED", "%"], ["farmhouseApproachRoad", "Approach road type", "UNIT", "text", "GUEST"],
    ["farmhouseElectricity", "Electricity connection", "UNIT", "boolean", "GUEST"], ["farmhouseWater", "Water source", "UNIT", "text", "GUEST"],
  ]],
  ["FARMHOUSES", "Farmhouses", 7, 7, [
    ["farmhouseBuiltUpArea", "Built-up area", "UNIT", "number", "GUEST", "sq ft"], ["farmhouseBedrooms", "Bedrooms", "UNIT", "number", "GUEST"],
    ["farmhouseBathrooms", "Bathrooms", "UNIT", "number", "GUEST"], ["farmhouseGardenArea", "Garden / orchard area", "UNIT", "number", "REGISTERED", "sq ft"],
    ["farmhousePool", "Swimming pool", "UNIT", "boolean", "REGISTERED"], ["farmhouseCaretaker", "Caretaker accommodation", "UNIT", "boolean", "REGISTERED"],
    ["farmhouseFurnishing", "Furnishing", "UNIT", "select", "REGISTERED", undefined, "Features", ["Unfurnished", "Semi-furnished", "Furnished"]],
  ]],
  ["RAW_LAND", "Raw Land", 5, 4, [
    ["rawLandDevelopmentStatus", "Development status", "UNIT", "select", "GUEST", undefined, "Site", ["Undeveloped", "Partly developed", "Access road only", "Other"]],
    ["rawLandBoundary", "Boundary demarcation", "UNIT", "select", "REGISTERED", undefined, "Site", ["Surveyed", "Fenced", "Wall", "Not demarcated"]],
    ["rawLandSoilReport", "Soil report available", "UNIT", "boolean", "REGISTERED"], ["rawLandTopography", "Topography", "UNIT", "textarea", "REGISTERED"],
    ["rawLandWater", "Water source", "UNIT", "text", "REGISTERED"], ["rawLandElectricity", "Electricity connection distance", "UNIT", "number", "REGISTERED", "m"],
  ]],
  ["LAND_BANKING", "Land Banking", 7, 5, [
    ["landBankingParcelCount", "Parcel count", "PROJECT", "number", "GUEST"], ["landBankingAggregateArea", "Aggregate land area", "PROJECT", "number", "GUEST", "acres"],
    ["landBankingAssemblyStatus", "Land assembly status", "PROJECT", "select", "REGISTERED", undefined, "Portfolio", ["Assembled", "Partially assembled", "Under acquisition", "Disputed"]],
    ["landBankingHoldingPeriod", "Holding period", "PROJECT", "text", "PREMIUM"], ["landBankingZoning", "Zoning potential", "PROJECT", "textarea", "REGISTERED"],
    ["landBankingPriceHistory", "Verified land price history", "PROJECT", "textarea", "PREMIUM"], ["landBankingInfrastructure", "Planned infrastructure impact", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["RESIDENTIAL_LAND", "Residential Land", 6, 5, [
    ["residentialLandApproval", "Residential land approval", "UNIT", "select", "GUEST", undefined, "Approvals", ["Approved", "Applied", "Not approved", "Unverified"]],
    ["residentialLandLayout", "Approved layout reference", "PROJECT", "text", "REGISTERED"], ["residentialLandPlotCount", "Number of residential plots", "PROJECT", "number", "GUEST"],
    ["residentialLandServices", "Residential services", "PROJECT", "textarea", "REGISTERED"], ["residentialLandPlotSizes", "Plot size range", "PROJECT", "text", "GUEST"],
    ["residentialLandPossession", "Possession status", "UNIT", "text", "GUEST"],
  ]],
  ["COMMERCIAL_LAND", "Commercial Land", 6, 5, [
    ["commercialLandUse", "Permitted commercial use", "UNIT", "textarea", "GUEST"], ["commercialLandFrontage", "Commercial road frontage", "UNIT", "number", "GUEST", "ft"],
    ["commercialLandFAR", "FAR / FSI", "UNIT", "number", "REGISTERED"], ["commercialLandTraffic", "Traffic / visibility assessment", "UNIT", "textarea", "PREMIUM"],
    ["commercialLandCorner", "Corner / junction location", "UNIT", "boolean", "GUEST"], ["commercialLandAccess", "Commercial access", "UNIT", "text", "REGISTERED"],
  ]],
  ["INDUSTRIAL_LAND", "Industrial Land", 6, 5, [
    ["industrialLandZone", "Industrial zone", "UNIT", "text", "GUEST"], ["industrialLandPermittedUse", "Permitted industrial use", "UNIT", "textarea", "GUEST"],
    ["industrialLandPower", "Power load availability", "UNIT", "number", "REGISTERED", "kW"], ["industrialLandWater", "Industrial water supply", "UNIT", "textarea", "REGISTERED"],
    ["industrialLandRoad", "Heavy vehicle road access", "UNIT", "boolean", "GUEST"], ["industrialLandEnvironment", "Environmental restrictions", "UNIT", "textarea", "REGISTERED"],
  ]],
  ["INSTITUTIONAL_LAND", "Institutional Land", 6, 5, [
    ["institutionalLandUse", "Permitted institutional use", "UNIT", "textarea", "GUEST"], ["institutionalLandCampusArea", "Campus development area", "UNIT", "number", "REGISTERED", "acres"],
    ["institutionalLandAccess", "Public transport / access", "UNIT", "textarea", "GUEST"], ["institutionalLandApprovals", "Institutional approvals", "UNIT", "textarea", "REGISTERED"],
    ["institutionalLandUtilities", "Utility capacity", "UNIT", "textarea", "REGISTERED"], ["institutionalLandExpansion", "Expansion potential", "UNIT", "textarea", "PREMIUM"],
  ]],
  ["PLANTATION_LAND", "Plantation Land", 6, 5, [
    ["plantationCropSpecies", "Crop / tree species", "UNIT", "textarea", "GUEST"], ["plantationTreeCount", "Tree count", "UNIT", "number", "REGISTERED"],
    ["plantationAge", "Plantation age", "UNIT", "number", "REGISTERED", "years"], ["plantationIrrigation", "Irrigation system", "UNIT", "textarea", "GUEST"],
    ["plantationYield", "Historical harvest yield", "UNIT", "number", "PREMIUM", "tonnes / year"], ["plantationAccessRoad", "Internal access roads", "UNIT", "textarea", "REGISTERED"],
  ]],
  ["JOINT_DEVELOPMENT_LAND", "Joint Development Land", 7, 6, [
    ["jdaLandownerCount", "Landowner count", "PROJECT", "number", "REGISTERED"], ["jdaDeveloperName", "Proposed development partner", "PROJECT", "text", "GUEST"],
    ["jdaStatus", "JDA status", "PROJECT", "select", "REGISTERED", undefined, "Agreement", ["Draft", "Negotiation", "Executed", "Terminated", "Unverified"]],
    ["jdaSharingModel", "Area / revenue sharing model", "PROJECT", "textarea", "PREMIUM"], ["jdaLandownerShare", "Landowner share", "PROJECT", "text", "PREMIUM"],
    ["jdaDeveloperShare", "Developer share", "PROJECT", "text", "PREMIUM"], ["jdaDevelopmentObligations", "Development obligations", "PROJECT", "textarea", "REGISTERED"],
  ]],
];

const mixedCommon: Spec[] = [
  ["mixedUseModel", "Mixed-use model", "PROJECT", "select", "GUEST", undefined, "Development mix", ["Residential + commercial", "Retail + office", "Residential + retail", "Township", "Transit-oriented", "Live-work-play", "Business district"]],
  ["mixedUseTotalLandArea", "Total development area", "PROJECT", "number", "GUEST", "acres", "Development mix"],
  ["mixedUseResidentialAllocation", "Residential allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseCommercialAllocation", "Commercial allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseRetailAllocation", "Retail allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseOfficeAllocation", "Office allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseInstitutionalAllocation", "Institutional allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseOpenSpaceAllocation", "Open space allocation", "PROJECT", "number", "REGISTERED", "%", "Component allocation"],
  ["mixedUseComponentPlan", "Component master plan", "PROJECT", "textarea", "REGISTERED", undefined, "Component allocation"],
  ["mixedUsePhasing", "Component-wise phasing", "PROJECT", "textarea", "REGISTERED", undefined, "Phasing"],
  ["mixedUseTransit", "Transit / public transport integration", "PROJECT", "textarea", "GUEST", undefined, "Connectivity"],
  ["mixedUsePedestrianNetwork", "Pedestrian network", "PROJECT", "textarea", "REGISTERED", undefined, "Connectivity"],
  ["mixedUseSharedInfrastructure", "Shared infrastructure", "PROJECT", "textarea", "REGISTERED", undefined, "Infrastructure"],
  ["mixedUseUsePermissions", "Land-use permissions by component", "PROJECT", "textarea", "REGISTERED", undefined, "Legal & approvals"],
  ["mixedUseComponentCount", "Number of components", "PROJECT", "number", "GUEST", undefined, "Development mix"],
];

const mixedSubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["RESIDENTIAL_COMMERCIAL", "Residential + Commercial Development", 6, 5, [
    ["mixedHomesCount", "Residential homes / units", "PROJECT", "number", "GUEST"], ["mixedShopCount", "Commercial shops", "PROJECT", "number", "GUEST"],
    ["mixedOfficeCount", "Commercial offices", "PROJECT", "number", "REGISTERED"], ["mixedPodiumRetail", "Podium retail", "PROJECT", "boolean", "REGISTERED"],
    ["mixedSeparateEntries", "Separate residential / commercial entries", "PROJECT", "boolean", "REGISTERED"],
  ]],
  ["RETAIL_OFFICE", "Retail + Office Development", 5, 5, [
    ["retailGrossLeasableArea", "Retail gross leasable area", "PROJECT", "number", "GUEST", "sq ft"], ["officeGrossLeasableArea", "Office gross leasable area", "PROJECT", "number", "GUEST", "sq ft"],
    ["retailOfficeCirculation", "Separate circulation", "PROJECT", "textarea", "REGISTERED"], ["anchorTenantPlan", "Anchor tenant plan", "PROJECT", "textarea", "PREMIUM"],
    ["retailOfficeParking", "Retail / office parking allocation", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["RESIDENTIAL_RETAIL", "Residential + Retail Development", 5, 5, [
    ["residentialTowerCount", "Residential towers", "PROJECT", "number", "GUEST"], ["retailFloorCount", "Retail floors", "PROJECT", "number", "REGISTERED"],
    ["retailFrontage", "Retail frontage", "PROJECT", "number", "REGISTERED", "ft"], ["retailServiceAccess", "Dedicated retail service access", "PROJECT", "boolean", "REGISTERED"],
    ["residentialPrivacyPlan", "Residential privacy / access plan", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["MIXED_USE_TOWNSHIP", "Mixed-use Township", 8, 5, [
    ["townshipSectorCount", "Sectors / clusters", "PROJECT", "number", "GUEST"], ["townshipResidentialPlots", "Residential plots", "PROJECT", "number", "GUEST"],
    ["townshipApartmentCount", "Apartment units", "PROJECT", "number", "GUEST"], ["townshipVillaCount", "Villas", "PROJECT", "number", "GUEST"],
    ["townshipCommercialUnits", "Commercial units", "PROJECT", "number", "GUEST"], ["townshipSocialInfrastructure", "Schools / hospitals / social infrastructure", "PROJECT", "textarea", "REGISTERED"],
    ["townshipRoadNetwork", "Internal road network", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["TRANSIT_ORIENTED", "Transit-Oriented Development (TOD)", 6, 5, [
    ["todTransitNode", "Transit node / station", "PROJECT", "text", "GUEST"], ["todWalkingDistance", "Distance to transit node", "PROJECT", "number", "GUEST", "m"],
    ["todDensity", "Planned density", "PROJECT", "text", "REGISTERED"], ["todParkingStrategy", "Parking strategy", "PROJECT", "textarea", "REGISTERED"],
    ["todActiveFrontage", "Active street frontage", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["LIVE_WORK_PLAY", "Live-Work-Play Development", 6, 5, [
    ["liveWorkHomes", "Living units", "PROJECT", "number", "GUEST"], ["liveWorkOffice", "Workspaces", "PROJECT", "number", "GUEST"],
    ["liveWorkLeisure", "Leisure / recreation components", "PROJECT", "textarea", "REGISTERED"], ["liveWorkPublicRealm", "Public realm / open space", "PROJECT", "textarea", "REGISTERED"],
    ["liveWorkWalkability", "Walkability plan", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["INTEGRATED_BUSINESS_DISTRICT", "Integrated Business District", 7, 6, [
    ["businessDistrictOfficeArea", "Office development area", "PROJECT", "number", "GUEST", "sq ft"], ["businessDistrictRetailArea", "Retail area", "PROJECT", "number", "GUEST", "sq ft"],
    ["businessDistrictHospitality", "Hospitality component", "PROJECT", "textarea", "REGISTERED"], ["businessDistrictConvention", "Convention / event facilities", "PROJECT", "textarea", "REGISTERED"],
    ["businessDistrictTransport", "Transport infrastructure", "PROJECT", "textarea", "REGISTERED"],
  ]],
];

const specialCommon: Spec[] = [
  ["specialSituationType", "Special situation type", "PROJECT", "select", "GUEST", undefined, "Case profile", ["Redevelopment", "Stalled", "NCLT / insolvency", "Distressed", "Auction", "Foreclosed", "Joint venture", "SRA", "Incomplete construction"]],
  ["originalProjectName", "Original project name", "PROJECT", "text", "GUEST", undefined, "Project history"],
  ["originalDeveloper", "Original developer", "PROJECT", "text", "GUEST", undefined, "Project history"],
  ["currentDeveloperOrRP", "Current developer / resolution professional", "PROJECT", "text", "REGISTERED", undefined, "Project history"],
  ["legalCaseReference", "Legal case reference", "PROJECT", "text", "REGISTERED", undefined, "Legal status"],
  ["ncltCaseNumber", "NCLT case number", "PROJECT", "text", "REGISTERED", undefined, "Legal status"],
  ["insolvencyStatus", "Insolvency status", "PROJECT", "select", "GUEST", undefined, "Legal status", ["Not applicable", "Admission pending", "In CIRP", "Resolution plan approved", "Liquidation", "Closed"]],
  ["constructionCompletionPercent", "Construction completion", "PROJECT", "number", "GUEST", "%", "Construction"],
  ["pendingConstruction", "Pending construction", "PROJECT", "textarea", "REGISTERED", undefined, "Construction"],
  ["outstandingDues", "Outstanding dues", "PROJECT", "textarea", "INTERNAL", undefined, "Internal finance"],
  ["ownershipTitleStatus", "Ownership / title status", "PROJECT", "select", "REGISTERED", undefined, "Legal status", ["Clear", "Under review", "Disputed", "Court-monitored", "Unverified"]],
  ["courtTribunalOrders", "Court / tribunal orders summary", "PROJECT", "textarea", "REGISTERED", undefined, "Legal status"],
  ["saleAuctionStatus", "Sale / auction status", "PROJECT", "select", "GUEST", undefined, "Disposition", ["Not offered", "Expression of interest", "Auction scheduled", "Under offer", "Sold", "Withdrawn"]],
  ["reservePrice", "Reserve price", "UNIT", "number", "GUEST", "INR", "Disposition"],
  ["expectedCompletion", "Expected completion", "PROJECT", "date", "GUEST", undefined, "Construction"],
  ["possessionStatus", "Possession status", "UNIT", "select", "GUEST", undefined, "Possession", ["With owner", "With developer", "Vacant", "Occupied", "Under litigation", "Not known"]],
  ["verificationDocuments", "Verification documents summary", "PROJECT", "textarea", "REGISTERED", undefined, "Verification"],
  ["specialAssetAvailability", "Asset availability", "UNIT", "select", "GUEST", undefined, "Availability", ["Available", "Reserved", "On hold", "Under negotiation", "Sold", "Not for sale", "Unverified"]],
];

const specialSubcategories: Array<[string, string, number, number, Spec[]]> = [
  ["REDEVELOPMENT", "Redevelopment Projects", 6, 5, [
    ["redevelopmentSocietyName", "Society / association", "PROJECT", "text", "REGISTERED"], ["redevelopmentExistingUnits", "Existing units", "PROJECT", "number", "GUEST"],
    ["redevelopmentRehabUnits", "Rehabilitation units", "PROJECT", "number", "REGISTERED"], ["redevelopmentFreeSaleUnits", "Free-sale units", "PROJECT", "number", "GUEST"],
    ["redevelopmentConsentStatus", "Member consent status", "PROJECT", "select", "REGISTERED", undefined, "Approvals", ["Verified", "In progress", "Disputed", "Unverified"]],
    ["redevelopmentDeveloperObligations", "Developer obligations", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["SOCIETY_REDEVELOPMENT", "Society Redevelopment", 6, 5, [
    ["societyMemberCount", "Society member count", "PROJECT", "number", "REGISTERED"], ["societyRehabArea", "Rehab area commitment", "PROJECT", "number", "REGISTERED", "sq ft"],
    ["societyCorpus", "Corpus / hardship compensation terms", "PROJECT", "textarea", "INTERNAL"], ["societyTransitRent", "Transit rent commitment", "PROJECT", "text", "REGISTERED"],
    ["societyApprovals", "Society / authority approvals", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["STALLED_PROJECTS", "Stalled Projects", 5, 4, [
    ["stalledSince", "Stalled since", "PROJECT", "date", "GUEST"], ["stalledReason", "Reason for delay", "PROJECT", "textarea", "GUEST"],
    ["stalledWorkRemaining", "Remaining work", "PROJECT", "textarea", "REGISTERED"], ["stalledDuesSummary", "Outstanding dues summary", "PROJECT", "textarea", "INTERNAL"],
    ["stalledRevivalPlan", "Revival / completion plan", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["NCLT_INSOLVENCY", "NCLT / Insolvency Assets", 7, 5, [
    ["ncltAdmissionDate", "CIRP admission date", "PROJECT", "date", "REGISTERED"], ["ncltResolutionProfessional", "Resolution professional", "PROJECT", "text", "REGISTERED"],
    ["ncltResolutionPlanStatus", "Resolution plan status", "PROJECT", "select", "GUEST", undefined, "Insolvency", ["Invited", "Submitted", "Approved", "Rejected", "Pending"]],
    ["ncltCreditorCommitteeStatus", "Committee of creditors status", "PROJECT", "text", "INTERNAL"], ["ncltAssetSchedule", "Asset schedule reference", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["DISTRESSED_ASSETS", "Distressed Assets", 5, 4, [
    ["distressReason", "Distress classification", "PROJECT", "select", "GUEST", undefined, "Asset status", ["Financial", "Legal", "Construction", "Possession", "Other"]],
    ["distressIndicativeDiscount", "Indicative discount", "UNIT", "number", "PREMIUM", "%"], ["distressDues", "Outstanding dues", "UNIT", "textarea", "INTERNAL"],
    ["distressSaleAuthority", "Sale authority", "PROJECT", "text", "REGISTERED"], ["distressDueDiligence", "Due-diligence conditions", "PROJECT", "textarea", "REGISTERED"],
  ]],
  ["AUCTION_PROPERTIES", "Auction Properties", 6, 5, [
    ["auctionConductingAuthority", "Auction conducting authority", "PROJECT", "text", "GUEST"], ["auctionNoticeDate", "Auction notice date", "PROJECT", "date", "GUEST"],
    ["auctionDate", "Auction date", "UNIT", "date", "GUEST"], ["auctionEMDAmount", "EMD amount", "UNIT", "number", "REGISTERED", "INR"],
    ["auctionBidIncrement", "Bid increment", "UNIT", "number", "REGISTERED", "INR"], ["auctionInspectionWindow", "Inspection window", "PROJECT", "text", "REGISTERED"],
  ]],
  ["FORECLOSED_PROPERTIES", "Foreclosed Properties", 5, 4, [
    ["foreclosureLender", "Lender / secured creditor", "PROJECT", "text", "GUEST"], ["foreclosurePossessionType", "Possession type", "UNIT", "select", "GUEST", undefined, "Possession", ["Physical", "Symbolic", "Vacant", "Occupied", "Disputed"]],
    ["foreclosureAuctionReference", "Auction / sale reference", "PROJECT", "text", "REGISTERED"], ["foreclosureDues", "Indicative dues", "UNIT", "number", "INTERNAL", "INR"],
    ["foreclosureTitleReview", "Title review status", "PROJECT", "select", "REGISTERED", undefined, "Legal", ["Reviewed", "Pending", "Adverse", "Unverified"]],
  ]],
  ["JOINT_VENTURE_PROJECTS", "Joint Venture Projects", 6, 5, [
    ["jointVentureLandowner", "Landowner / partner organisation", "PROJECT", "text", "REGISTERED"], ["jointVentureDeveloper", "Development partner", "PROJECT", "text", "GUEST"],
    ["jointVentureStructure", "JV structure", "PROJECT", "textarea", "REGISTERED"], ["jointVentureAreaShare", "Area-sharing terms", "PROJECT", "textarea", "PREMIUM"],
    ["jointVentureRevenueShare", "Revenue-sharing terms", "PROJECT", "textarea", "PREMIUM"],
  ]],
  ["SRA_PROJECTS", "SRA Projects", 7, 5, [
    ["sraAuthority", "SRA / rehabilitation authority", "PROJECT", "text", "GUEST"], ["sraEligibleOccupants", "Eligible occupant count", "PROJECT", "number", "REGISTERED"],
    ["sraRehabComponent", "Rehabilitation component", "PROJECT", "textarea", "REGISTERED"], ["sraSaleComponent", "Sale component", "PROJECT", "textarea", "GUEST"],
    ["sraApprovalStatus", "Scheme approval status", "PROJECT", "select", "REGISTERED", undefined, "Approvals", ["Approved", "Applied", "In review", "Rejected", "Unverified"]],
  ]],
  ["INCOMPLETE_CONSTRUCTION", "Incomplete Construction", 5, 4, [
    ["incompleteWorkPercent", "Work completion", "PROJECT", "number", "GUEST", "%"], ["incompletePendingWorks", "Pending works", "PROJECT", "textarea", "REGISTERED"],
    ["incompleteCompletionCost", "Estimated completion cost", "PROJECT", "number", "PREMIUM", "INR"], ["incompleteSafetyStatus", "Site safety status", "PROJECT", "textarea", "REGISTERED"],
    ["incompleteUtilities", "Utilities completion", "PROJECT", "textarea", "REGISTERED"],
  ]],
];

export const EXTENDED_PROPERTY_CATEGORIES: PropertyCategory[] = [
  makeCategory("INDUSTRIAL", "Industrial", "INDUSTRIAL",
    "Industrial plots, sheds, factories, warehouses and specialised industrial / logistics assets. Operational industrial use and transferable real estate are recorded separately.",
    industrialCommon, industrialSubcategories),
  makeCategory("INSTITUTIONAL", "Institutional", "INSTITUTIONAL",
    "Institutional premises and capacity assets. Healthcare, education, government, sports and religious facility records must not contain patient, student, worshipper or other sensitive personal data.",
    institutionalCommon, institutionalSubcategories),
  makeCategory("HOSPITALITY", "Hospitality", "HOSPITALITY",
    "Hospitality property, operating business and accommodation inventory are separate records. Guest identity, medical records and personal travel histories are not part of the property intelligence database.",
    hospitalityCommon, hospitalitySubcategories),
  makeCategory("LAND_AGRICULTURE", "Land & Agriculture", "LAND",
    "Land parcels, agriculture, farmhouse land and developed farmhouses are distinct asset types. Agricultural land is never represented as approved residential land without verified conversion evidence.",
    landCommon, landSubcategories),
  makeCategory("MIXED_USE", "Mixed-use Developments", "MIXED_USE",
    "A single project contains separately identified components (residential, retail, office, hospitality or institutional) with their own inventory, pricing, approvals and availability.",
    mixedCommon, mixedSubcategories),
  makeCategory("REDEVELOPMENT", "Special Situation & Redevelopment", "REDEVELOPMENT",
    "Redevelopment, stalled, insolvency, distressed, auction, foreclosure and incomplete assets require legal-status and possession disclosures. A listing is not an endorsement of title or transaction eligibility.",
    specialCommon, specialSubcategories),
];

export const EXTENDED_CATEGORY_AMENITIES: Record<string, Array<{ id: string; label: string; group: string; statuses: string[] }>> = {
  INDUSTRIAL: [
    ["heavyVehicleAccess", "Heavy vehicle access", "Logistics"], ["loadingDock", "Loading dock", "Logistics"], ["truckParking", "Truck parking", "Logistics"],
    ["industrialWater", "Industrial water supply", "Utilities"], ["effluentTreatment", "Effluent treatment", "Utilities"], ["gasPipeline", "Gas pipeline", "Utilities"],
    ["highPowerConnection", "High-capacity power", "Utilities"], ["fireHydrant", "Fire hydrant network", "Safety"], ["hazardousStorage", "Hazardous-material storage", "Safety"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
  INSTITUTIONAL: [
    ["ambulanceAccess", "Ambulance access", "Healthcare"], ["medicalGas", "Medical gas", "Healthcare"], ["accessibleCampus", "Accessible campus", "Accessibility"],
    ["sportsGrounds", "Sports grounds", "Facilities"], ["laboratories", "Laboratories", "Facilities"], ["hostelFacilities", "Hostel facilities", "Facilities"],
    ["auditorium", "Auditorium", "Facilities"], ["library", "Library", "Facilities"], ["emergencyExits", "Emergency exits", "Safety"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
  HOSPITALITY: [
    ["guestRooms", "Guest rooms", "Accommodation"], ["restaurant", "Restaurant", "Dining"], ["conferenceFacilities", "Conference facilities", "Events"],
    ["swimmingPool", "Swimming pool", "Recreation"], ["spa", "Spa / wellness", "Wellness"], ["housekeeping", "Housekeeping", "Services"],
    ["airportTransfer", "Airport transfer", "Services"], ["revenueManagement", "Revenue management service", "Operations"], ["eventLawn", "Event lawn", "Events"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
  LAND_AGRICULTURE: [
    ["boundaryFencing", "Boundary fencing", "Parcel infrastructure"], ["irrigation", "Irrigation", "Agriculture"], ["borewell", "Borewell", "Utilities"],
    ["canalWater", "Canal water", "Utilities"], ["farmRoad", "Farm access road", "Access"], ["electricityConnection", "Electricity connection", "Utilities"],
    ["soilTesting", "Soil testing", "Agriculture"], ["dripIrrigation", "Drip irrigation", "Agriculture"], ["orchard", "Orchard / plantation", "Agriculture"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
  MIXED_USE: [
    ["separateAccess", "Separate component access", "Circulation"], ["pedestrianRealm", "Pedestrian public realm", "Public realm"], ["transitConnection", "Transit connection", "Connectivity"],
    ["sharedParking", "Shared parking", "Infrastructure"], ["componentUtilities", "Separate component utilities", "Utilities"], ["publicOpenSpace", "Public open space", "Public realm"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
  REDEVELOPMENT: [
    ["siteSafety", "Site safety controls", "Construction"], ["courtOrderCompliance", "Court / tribunal order compliance", "Legal"], ["rehabilitationFacilities", "Rehabilitation facilities", "Rehabilitation"],
    ["temporaryUtilities", "Temporary utilities", "Utilities"], ["constructionInsurance", "Construction insurance", "Construction"],
  ].map(([id, label, group]) => ({ id, label, group, statuses: ["AVAILABLE", "NOT_AVAILABLE", "PLANNED", "UNDER_DEVELOPMENT", "CHARGEABLE", "UNVERIFIED"] })),
};
