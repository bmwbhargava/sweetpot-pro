export const SWEETPOT_HQ_COORDS = {
  lat: 12.9901,
  lng: 77.5083,
};

export const BENGALURU_AREA_COORDS: Record<string, { lat: number; lng: number }> = {
  '560091': { lat: 12.9901, lng: 77.5083 }, // Sunkadakatte
  '560058': { lat: 13.0285, lng: 77.5197 }, // Peenya
  '560040': { lat: 12.9719, lng: 77.5326 }, // Vijayanagar
  '560010': { lat: 12.9982, lng: 77.5530 }, // Rajajinagar
  '560001': { lat: 12.9716, lng: 77.5946 }, // Bengaluru Central
};

export const GMP_MAP_ID = 'DEMO_MAP_ID';
export const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export function buildGoogleMapsDirectionsUrl(destinationAddress: string): string {
  const origin = encodeURIComponent('Sunkadakatte, Bengaluru, Karnataka 560091, India');
  const dest = encodeURIComponent(destinationAddress);
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving`;
}
