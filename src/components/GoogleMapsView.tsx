import React, { useState } from 'react';
import { APIProvider, AdvancedMarker, InfoWindow, Map as GoogleMap, Pin } from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin } from 'lucide-react';
import {
  BENGALURU_AREA_COORDS,
  buildGoogleMapsDirectionsUrl,
  GMP_ATTRIBUTION_ID,
  GMP_MAP_ID,
  SWEETPOT_HQ_COORDS,
} from '../lib/mapsConfig';
import { BUSINESS_INFO } from '../lib/seedData';
import { useApp } from '../context/AppContext';

export function GoogleMapsView({ heightClass = 'h-[400px]' }: { heightClass?: string }) {
  const { deliveryAreas, mapsQuotaExceeded } = useApp();
  const [selectedPin, setSelectedPin] = useState<'hq' | string | null>('hq');
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey || mapsQuotaExceeded) {
    return (
      <div className={`${heightClass} w-full bg-[#171717] border border-white/10 flex flex-col items-center justify-center p-8 text-center`}>
        <MapPin className="w-8 h-8 text-[#D4AF37] mb-3" />
        <p className="font-display text-2xl text-white mb-2">Sweetpot Products HQ</p>
        <p className="text-sm text-white/70 max-w-md mb-5">
          {BUSINESS_INFO.fullAddress}
        </p>
        <a
          href={buildGoogleMapsDirectionsUrl(BUSINESS_INFO.fullAddress)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors"
        >
          <span>Open in Google Maps</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    );
  }

  return (
    <div className={`${heightClass} w-full relative overflow-hidden border border-white/10 bg-[#171717]`}>
      <APIProvider apiKey={apiKey} language="en" region="IN">
        <GoogleMap
          style={{ width: '100%', height: '100%' }}
          defaultCenter={SWEETPOT_HQ_COORDS}
          defaultZoom={12}
          mapId={GMP_MAP_ID}
          internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
          gestureHandling="cooperative"
          disableDefaultUI={false}
        >
          <AdvancedMarker
            position={SWEETPOT_HQ_COORDS}
            onClick={() => setSelectedPin('hq')}
            title="SWEETPOT PRODUCTS HQ"
          >
            <Pin background="#D4AF37" borderColor="#101010" glyphColor="#101010" />
          </AdvancedMarker>

          {selectedPin === 'hq' && (
            <InfoWindow
              position={SWEETPOT_HQ_COORDS}
              onCloseClick={() => setSelectedPin(null)}
            >
              <div className="p-1 text-[#101010] max-w-[220px]">
                <p className="font-semibold text-sm">SWEETPOT PRODUCTS</p>
                <p className="text-xs text-neutral-600 mt-1">{BUSINESS_INFO.addressLine1}, {BUSINESS_INFO.addressLine2}</p>
                <a
                  href={buildGoogleMapsDirectionsUrl(BUSINESS_INFO.fullAddress)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-2 text-xs font-semibold text-[#1478C8] underline"
                >
                  Get Directions
                </a>
              </div>
            </InfoWindow>
          )}

          {deliveryAreas
            .filter((area) => area.active && BENGALURU_AREA_COORDS[area.pinCode] && area.pinCode !== '560091')
            .map((area) => {
              const coords = BENGALURU_AREA_COORDS[area.pinCode];
              return (
                <React.Fragment key={area.id}>
                  <AdvancedMarker
                    position={coords}
                    onClick={() => setSelectedPin(area.id)}
                    title={`${area.name} (${area.pinCode})`}
                  >
                    <Pin background="#1478C8" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={0.85} />
                  </AdvancedMarker>
                  {selectedPin === area.id && (
                    <InfoWindow
                      position={coords}
                      onCloseClick={() => setSelectedPin(null)}
                    >
                      <div className="p-1 text-[#101010] max-w-[200px]">
                        <p className="font-semibold text-sm">{area.name}</p>
                        <p className="text-xs text-neutral-600">PIN {area.pinCode} · Delivery ₹{area.deliveryCharge}</p>
                        {area.freeAbove ? (
                          <p className="text-xs text-[#285C36] mt-0.5">Free above ₹{area.freeAbove}</p>
                        ) : null}
                      </div>
                    </InfoWindow>
                  )}
                </React.Fragment>
              );
            })}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
