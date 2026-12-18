import { useEffect, useRef, useState } from "react";
import { ExternalLink, Map as MapIcon, Minus, Navigation, Plus, Satellite } from "lucide-react";
import type { Project } from "@/types";
import type { Coords } from "@/lib/geo";
import { geocodeAddress, loadGoogleMaps } from "@/lib/geocoding";

type MapProject = Pick<Project, "name" | "location" | "city" | "lat" | "lng">;

/** Google Maps JavaScript view with a project marker and direct directions links. */
export default function ProjectLocationMap({
  project,
  immersive = false,
  originCoords = null,
}: {
  project: MapProject;
  immersive?: boolean;
  originCoords?: Coords | null;
}) {
  const [mapType, setMapType] = useState<"roadmap" | "satellite">("roadmap");
  const [zoom, setZoom] = useState(14);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const mapTypeRef = useRef(mapType);
  const zoomRef = useRef(zoom);

  const hasCoordinates = typeof project.lat === "number" && typeof project.lng === "number"
    && Number.isFinite(project.lat) && Number.isFinite(project.lng);
  const locationText = [project.location, project.city].filter(Boolean).join(", ");
  const mapQuery = hasCoordinates
    ? String(project.lat) + "," + String(project.lng)
    : [project.name, locationText].filter(Boolean).join(", ");
  const googleMapsUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(mapQuery);
  const directionsParams = new URLSearchParams({ api: "1", destination: mapQuery });
  if (originCoords) directionsParams.set("origin", originCoords.lat + "," + originCoords.lng);
  const directionsUrl = "https://www.google.com/maps/dir/?" + directionsParams.toString();
  const streetViewUrl = hasCoordinates
    ? "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + encodeURIComponent(project.lat + "," + project.lng)
    : null;

  const surfaceClass = immersive
    ? "absolute inset-0 overflow-hidden bg-[#06090f]"
    : "overflow-hidden rounded-3xl border border-white/10 bg-[#0a0d14]";

  useEffect(() => {
    mapTypeRef.current = mapType;
    mapInstanceRef.current?.setMapTypeId(mapType);
  }, [mapType]);

  useEffect(() => {
    zoomRef.current = zoom;
    mapInstanceRef.current?.setZoom(zoom);
  }, [zoom]);

  useEffect(() => {
    let cancelled = false;
    let marker: any = null;
    setMapReady(false);
    setMapError(null);
    mapInstanceRef.current = null;

    async function initializeMap() {
      try {
        await loadGoogleMaps();
        let center: Coords;
        if (hasCoordinates) {
          center = { lat: Number(project.lat), lng: Number(project.lng) };
        } else {
          const geocoded = await geocodeAddress(mapQuery);
          center = { lat: geocoded.lat, lng: geocoded.lng };
        }

        if (cancelled || !mapElementRef.current) return;
        const map = new window.google.maps.Map(mapElementRef.current, {
          center,
          zoom: zoomRef.current,
          mapTypeId: mapTypeRef.current,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          clickableIcons: true,
          gestureHandling: immersive ? "greedy" : "cooperative",
        });
        marker = new window.google.maps.Marker({
          position: center,
          map,
          title: project.name,
        });
        mapInstanceRef.current = map;
        setMapReady(true);
      } catch (error) {
        if (cancelled) return;
        const diagnostic = error instanceof Error ? error.message : "";
        setMapError(
          /key not configured/i.test(diagnostic)
            ? "The Google Maps browser key is missing. Configure VITE_GOOGLE_MAPS_API_KEY in the frontend build environment."
            : "Google Maps could not load. Check the key's website restrictions and enable Maps JavaScript API and Geocoding API in Google Cloud.",
        );
        setMapReady(true);
      }
    }

    void initializeMap();
    return () => {
      cancelled = true;
      if (marker) marker.setMap(null);
      mapInstanceRef.current = null;
    };
  }, [project.name, project.location, project.city, project.lat, project.lng, mapQuery, hasCoordinates, immersive]);

  return (
    <div className={surfaceClass}>
      {!immersive && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Project location</p>
            <p className="mt-0.5 truncate text-xs text-white/55">{locationText || project.name}</p>
          </div>
          <MapTypeControls mapType={mapType} setMapType={setMapType} />
        </div>
      )}

      <div className={immersive ? "absolute inset-0" : "relative h-[300px] sm:h-[380px] lg:h-[430px]"}>
        <div
          ref={mapElementRef}
          className="absolute inset-0"
          role="application"
          aria-label={"Google Map showing " + project.name}
        />

        {!mapReady && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-[#101722] text-xs text-white/65">
            Loading Google Maps…
          </div>
        )}

        {mapError && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#101722] px-6 text-center">
            <MapIcon size={26} className="text-sky-300" />
            <p className="max-w-md text-sm text-white/75">{mapError}</p>
            <a href={googleMapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10">
              <ExternalLink size={13} /> Open location in Google Maps
            </a>
          </div>
        )}

        {!mapError && immersive && (
          <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#080b12]/90 p-2.5 shadow-xl backdrop-blur-xl sm:inset-x-5 sm:top-5 sm:p-3">
            <div className="hidden min-w-0 sm:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300">Google Maps</p>
              <p className="mt-0.5 max-w-[42vw] truncate text-xs text-white/70">{locationText || project.name}</p>
            </div>
            <MapTypeControls mapType={mapType} setMapType={setMapType} />
          </div>
        )}

        {!mapError && (
          <div className={"absolute z-10 flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#080b12]/90 shadow-lg backdrop-blur " + (immersive ? "right-3 top-20 sm:right-5 sm:top-24" : "right-3 top-3")}>
            <button
              type="button"
              onClick={() => setZoom((value) => Math.min(20, value + 1))}
              aria-label="Zoom in on the project map"
              className="grid size-10 place-items-center text-white/85 transition hover:bg-white/10 hover:text-white"
            >
              <Plus size={16} />
            </button>
            <span className="h-px bg-white/10" />
            <button
              type="button"
              onClick={() => setZoom((value) => Math.max(3, value - 1))}
              aria-label="Zoom out on the project map"
              className="grid size-10 place-items-center text-white/85 transition hover:bg-white/10 hover:text-white"
            >
              <Minus size={16} />
            </button>
          </div>
        )}

        {immersive && (
          <div className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap justify-center gap-2 sm:inset-x-5 sm:bottom-5">
            <MapActions googleMapsUrl={googleMapsUrl} directionsUrl={directionsUrl} streetViewUrl={streetViewUrl} />
          </div>
        )}
      </div>

      {!immersive && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 sm:px-5">
          <p className="text-[11px] text-white/45">{hasCoordinates ? "Map pin from verified project coordinates" : "Project address located on Google Maps"}</p>
          <MapActions googleMapsUrl={googleMapsUrl} directionsUrl={directionsUrl} streetViewUrl={streetViewUrl} />
        </div>
      )}
    </div>
  );
}

function MapTypeControls({
  mapType,
  setMapType,
}: {
  mapType: "roadmap" | "satellite";
  setMapType: (value: "roadmap" | "satellite") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-full border border-white/12 bg-black/35 p-1">
      <button
        type="button"
        onClick={() => setMapType("roadmap")}
        aria-pressed={mapType === "roadmap"}
        className={"inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition " + (mapType === "roadmap" ? "bg-[var(--trust)] text-white" : "text-white/70 hover:text-white")}
      >
        <MapIcon size={13} /> Map
      </button>
      <button
        type="button"
        onClick={() => setMapType("satellite")}
        aria-pressed={mapType === "satellite"}
        className={"inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition " + (mapType === "satellite" ? "bg-[var(--trust)] text-white" : "text-white/70 hover:text-white")}
      >
        <Satellite size={13} /> Satellite
      </button>
    </div>
  );
}

function MapActions({
  googleMapsUrl,
  directionsUrl,
  streetViewUrl,
}: {
  googleMapsUrl: string;
  directionsUrl: string;
  streetViewUrl: string | null;
}) {
  const linkClass = "inline-flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#080b12]/90 px-3.5 py-2.5 text-xs font-medium text-white/90 shadow-lg backdrop-blur transition hover:border-sky-400/45 hover:bg-[#101725] hover:text-white";
  return (
    <>
      <a href={directionsUrl} target="_blank" rel="noreferrer" className={linkClass}>
        <Navigation size={13} /> Directions
      </a>
      {streetViewUrl && (
        <a href={streetViewUrl} target="_blank" rel="noreferrer" className={linkClass}>
          <ExternalLink size={13} /> Street View
        </a>
      )}
      <a href={googleMapsUrl} target="_blank" rel="noreferrer" className={linkClass}>
        <ExternalLink size={13} /> Open in Google Maps
      </a>
    </>
  );
}