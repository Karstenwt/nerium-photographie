'use client';

import { useEffect, useRef, useState } from 'react';
import MagneticWord from '@/components/MagneticWord';
import 'leaflet/dist/leaflet.css';

const WORLD_BOUNDS = [[-85.05112878, -180], [85.05112878, 180]];
const OVERVIEW_CENTER = [15, -10];

const MARIAGES = [
  { lat: 46.32, lng: -0.46, lieu: 'Niort' },
  { lat: 46.58, lng: 0.34,  lieu: 'Poitiers' },
  { lat: 46.50, lng: -1.79, lieu: 'Les Sables-d\'Olonne' },
  { lat: 44.73, lng: 4.60,  lieu: 'Ardèche' },
  { lat: 47.39, lng: 0.69,  lieu: 'Tours' },
  { lat: 46.16, lng: -1.15, lieu: 'La Rochelle' },
  { lat: 46.84, lng: -0.49, lieu: 'Bressuire' },
  { lat: 47.06, lng: -0.88, lieu: 'Cholet' },
  { lat: 45.74, lng: -0.63, lieu: 'Saint-Jean-d\'Angély' },
  { lat: 44.84, lng: -0.58, lieu: 'Bordeaux' },
  { lat: 44.93, lng: 4.89,  lieu: 'Valence' },
  { lat: 44.05, lng: -123.09, lieu: 'Eugene, Oregon, USA' },
];

export default function MapMariages() {
  const mapRef       = useRef(null);
  const [visible, setVisible] = useState(false);
  const [loadError, setLoadError] = useState(false);

  // Only load leaflet when the section scrolls into view
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !mapRef.current) return;
    let cancelled = false;
    let map;

    import('leaflet').then(module => {
      if (cancelled || !mapRef.current) return;
      const L = module.default || module;

      map = L.map(mapRef.current, {
        minZoom:         0,
        zoomSnap:        0,
        maxBounds:       WORLD_BOUNDS,
        maxBoundsViscosity: 1,
        inertia:         false,
        bounceAtZoomLimits: false,
        zoomControl:     false,
        scrollWheelZoom: false,
      });

      let keepWorldView = true;
      let fittingWorld = false;
      const updateDragging = () => {
        const atWorldView = map.getZoom() <= map.getMinZoom() + 0.000001;
        if (atWorldView) {
          map.dragging.disable();
          keepWorldView = true;
          map.panTo(OVERVIEW_CENTER, { animate: false });
        } else {
          map.dragging.enable();
        }
      };
      const updateWorldLimits = () => {
        fittingWorld = true;
        // Recalculate the minimum for this screen without the previous limit.
        map.setMinZoom(0);
        // Fill the viewport rather than fitting a small globe inside the frame.
        const worldZoom = map.getBoundsZoom(WORLD_BOUNDS, true);
        if (keepWorldView) {
          map.setView(OVERVIEW_CENTER, worldZoom, { animate: false });
        } else if (map.getZoom() < worldZoom) {
          map.setZoom(worldZoom, { animate: false });
        }
        map.setMinZoom(worldZoom);
        fittingWorld = false;
        updateDragging();
      };
      updateWorldLimits();
      map.on('zoomstart', () => {
        if (!fittingWorld) keepWorldView = false;
      });
      map.on('zoomend', () => {
        if (!fittingWorld) updateDragging();
      });
      map.on('resize', updateWorldLimits);

      L.control.zoom({
        position: 'bottomright',
        zoomInTitle: 'Agrandir la carte',
        zoomOutTitle: 'Réduire la carte',
      }).addTo(map);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        noWrap: true,
        bounds: WORLD_BOUNDS,
        className: 'nr-map-tiles',
        referrerPolicy: 'strict-origin-when-cross-origin',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      const goldIcon = L.divIcon({
        className: 'nr-map-pin',
        html: `<div class="nr-map-marker"></div>`,
        iconSize:   [20, 20],
        iconAnchor: [10, 10],
        popupAnchor: [0, -16],
      });

      MARIAGES.forEach(m => {
        L.marker([m.lat, m.lng], { icon: goldIcon, title: m.lieu, riseOnHover: true })
          .addTo(map)
          .bindPopup(`
            <div class="nr-map-popup">
              <span>Un lieu, une histoire</span>
              <strong>${m.lieu}</strong>
            </div>
          `, { className: 'nr-map-popup-wrapper', closeButton: false });
      });

    }).catch(error => {
      if (cancelled) return;
      map?.remove();
      map = null;
      setLoadError(true);
      console.error('Impossible de charger la carte des mariages.', error);
    });

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [visible]);

  return (
    <section className="nr-map-section">
      <div className="nr-map-section__header">
        <p className="nr-map-section__label">Rayonnement</p>
        <h2 className="nr-map-section__title">
          60+ <MagneticWord>mariages</MagneticWord> à travers<br /><em>la France &amp; l&apos;international</em>
        </h2>
      </div>
      <div className="nr-map-frame">
        <div className="nr-map-caption" aria-hidden="true">
          <span className="nr-map-caption__line" />
          Quelques lieux de reportages
        </div>
        <div ref={mapRef} className="nr-map-container" role="region" aria-label="Carte des lieux de mariage" />
      </div>
      {loadError && <p role="status">La carte est momentanément indisponible.</p>}
    </section>
  );
}
