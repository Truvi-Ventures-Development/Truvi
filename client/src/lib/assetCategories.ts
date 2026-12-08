// Presentation asset taxonomy — mirrors ASSET_CATEGORIES on the server.
// Grouped into the sections the presentation page renders.

export interface CategoryMeta {
  value: string;
  label: string;
}

export interface AssetSection {
  key: string;
  title: string;
  description: string;
  categories: CategoryMeta[];
}

export const ASSET_SECTIONS: AssetSection[] = [
  {
    key: "maps",
    title: "Maps & Site Plans",
    description: "Location maps, site plans, and master plans.",
    categories: [
      { value: "LOCATION_MAP", label: "Location & Connectivity Map" },
      { value: "SITE_PLAN", label: "Site Plan" },
      { value: "MASTER_PLAN", label: "Master Plan" },
    ],
  },
  {
    key: "diagrams",
    title: "Diagrams & Layouts",
    description: "Sketches, floor plans, elevations, and technical layouts.",
    categories: [
      { value: "SKETCH_LAYOUT", label: "Project Sketch / Layout Plan" },
      { value: "PROJECT_LAYOUT_PDF", label: "Project Layout PDF" },
      { value: "FLOOR_PLAN", label: "Floor Plan" },
      { value: "ELEVATION", label: "Elevation Drawing" },
      { value: "PARKING_LAYOUT", label: "Parking Layout" },
      { value: "ELECTRICAL_PLUMBING", label: "Electrical & Plumbing Layout" },
    ],
  },
  {
    key: "exterior",
    title: "Exterior Photos",
    description: "Building fronts, facades, landscape, amenities, and site progress.",
    categories: [{ value: "EXTERIOR_IMAGE", label: "Exterior Photo" }],
  },
  {
    key: "interior",
    title: "Interior Photos",
    description: "Rooms, finishes, kitchens, bathrooms, and sample interiors.",
    categories: [{ value: "INTERIOR_IMAGE", label: "Interior Photo" }],
  },
  {
    key: "around-view",
    title: "360° Walkthrough",
    description: "Immersive 360° images or walkthrough videos.",
    categories: [{ value: "VIEW_360", label: "360° Project View" }],
  },
  {
    key: "design",
    title: "Design & 3D",
    description: "Architecture presentations, 3D renders, and design details.",
    categories: [
      { value: "STRUCTURAL_DESIGN", label: "Structural Design Details" },
      { value: "CONSTRUCTION_SPEC", label: "Construction Specification" },
      { value: "ARCHITECTURE_PRESENTATION", label: "Architecture Presentation" },
      { value: "RENDER_3D", label: "3D View / Rendering" },
    ],
  },
  {
    key: "gallery",
    title: "General Gallery",
    description: "Photos and videos that do not belong to a dedicated section.",
    categories: [
      { value: "GALLERY_IMAGE", label: "Gallery Image" },
      { value: "GALLERY_VIDEO", label: "Gallery Video" },
    ],
  },
  {
    key: "documents",
    title: "Documents & Reports",
    description: "Brochures, approvals, certificates, and technical documents.",
    categories: [
      { value: "BROCHURE", label: "Project Brochure (PDF)" },
      { value: "TECHNICAL_DOC", label: "Technical Document" },
      { value: "APPROVAL_DOC", label: "Approval Document" },
      { value: "APPROVAL_CERT", label: "Approval Certificate" },
      { value: "MATERIAL_SPEC", label: "Material Specification" },
      { value: "CAD_FILE", label: "CAD File (DWG/DXF)" },
      { value: "STRUCTURAL_REPORT", label: "Structural Report" },
      { value: "ENGINEERING_REPORT", label: "Engineering Report" },
    ],
  },
  {
    key: "progress",
    title: "Construction Progress",
    description: "Progress photos, reports, and updates for the project.",
    categories: [{ value: "PROGRESS_UPDATE", label: "Construction Progress Update" }],
  },
];

export const ALL_CATEGORIES: CategoryMeta[] = ASSET_SECTIONS.flatMap((s) => s.categories);

export function categoryLabel(value: string): string {
  return ALL_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

// Display labels for every project type — the current 7 options plus legacy
// values still stored on older projects. The selectable list (with emojis) and
// inventory vocabulary live in `@/lib/projectTypes`.
export const PROJECT_TYPE_LABELS: Record<string, string> = {
  APARTMENT: "Apartment",
  VILLA: "Villa / Row House",
  PLOTTED: "Plotted Development",
  COMMERCIAL: "Commercial",
  INDUSTRIAL: "Industrial",
  LAND: "Land",
  MIXED: "Mixed Project",
  // Legacy
  RESIDENTIAL: "Residential",
  MIXED_USE: "Mixed Use",
};
