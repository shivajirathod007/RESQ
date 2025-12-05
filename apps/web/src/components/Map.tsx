import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useAppStore } from '../store';
import axios from 'axios';

const BENGALURU_COORDS = [77.5946, 12.9716] as [number, number];

export const MapComponent: React.FC = () => {
    const mapContainer = useRef<HTMLDivElement>(null);
    const map = useRef<maplibregl.Map | null>(null);
    const { hazards, route, userLocation, destination, setDestination, setUserLocation } = useAppStore();
    const startMarker = useRef<maplibregl.Marker | null>(null);
    const endMarker = useRef<maplibregl.Marker | null>(null);

    useEffect(() => {
        if (map.current) return;
        if (!mapContainer.current) return;

        map.current = new maplibregl.Map({
            container: mapContainer.current,
            style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json', // Premium Dark Mode
            center: BENGALURU_COORDS,
            zoom: 12,
        });

        map.current.addControl(new maplibregl.NavigationControl(), 'top-right');

        // Geolocation Control
        const geolocate = new maplibregl.GeolocateControl({
            positionOptions: {
                enableHighAccuracy: true
            },
            trackUserLocation: true,
            showUserLocation: true,
            fitBoundsOptions: {
                maxZoom: 16
            }
        });
        map.current.addControl(geolocate, 'top-right');

        // Sync GeolocateControl with Store
        geolocate.on('geolocate', (e: any) => {
            const { latitude, longitude } = e.coords;
            setUserLocation({ lat: latitude, lng: longitude });
        });

        map.current.on('error', (e) => {
            console.error('Map error:', e);
        });

        map.current.on('load', async () => {
            // Trigger geolocation on load
            geolocate.trigger();

            // ... (rest of the load handler)

            // Graph rendering disabled to prevent OOM
            /*
            try {
                const response = await fetch('http://localhost:3000/api/graph');
                const graphData = await response.json();

                const nodes: any[] = [];
                const edges: any[] = [];

                for (const nodeId in graphData) {
                    const node = graphData[nodeId];
                    nodes.push({
                        type: 'Feature',
                        geometry: { type: 'Point', coordinates: [node.lon, node.lat] },
                        properties: { id: node.id }
                    });

                    if (node.neighbors) {
                        node.neighbors.forEach((neighbor: any) => {
                            const neighborNode = graphData[neighbor.nodeId];
                            if (neighborNode) {
                                edges.push({
                                    type: 'Feature',
                                    geometry: {
                                        type: 'LineString',
                                        coordinates: [[node.lon, node.lat], [neighborNode.lon, neighborNode.lat]]
                                    },
                                    properties: { weight: neighbor.weight }
                                });
                            }
                        });
                    }
                }

                // Add Edges Source & Layer
                map.current?.addSource('graph-edges', {
                    type: 'geojson',
                    data: { type: 'FeatureCollection', features: edges }
                });
                map.current?.addLayer({
                    id: 'graph-edges-line',
                    type: 'line',
                    source: 'graph-edges',
                    paint: {
                        'line-color': '#ffffff',
                        'line-opacity': 0.1, // Faint
                        'line-width': 1
                    }
                });

                // Add Nodes Source & Layer
                map.current?.addSource('graph-nodes', {
                    type: 'geojson',
                    data: { type: 'FeatureCollection', features: nodes }
                });
                map.current?.addLayer({
                    id: 'graph-nodes-circle',
                    type: 'circle',
                    source: 'graph-nodes',
                    paint: {
                        'circle-color': '#00ffff', // Cyan
                        'circle-radius': 3,
                        'circle-opacity': 0.6,
                        'circle-blur': 0.2
                    }
                });

            } catch (error) {
                console.error('Error loading graph:', error);
            }
            */

            // Add flood polygon source and layer
            map.current?.addSource('hazards', {
                type: 'geojson',
                data: {
                    type: 'FeatureCollection',
                    features: [],
                },
            });

            map.current?.addLayer({
                id: 'hazards-fill',
                type: 'fill',
                source: 'hazards',
                paint: {
                    'fill-color': '#ef4444', // Red for danger
                    'fill-opacity': 0.4,
                    'fill-outline-color': '#b91c1c'
                },
            });

            // Add route source and layer
            map.current?.addSource('route', {
                type: 'geojson',
                data: {
                    type: 'FeatureCollection',
                    features: [],
                },
            });

            map.current?.addLayer({
                id: 'route-line',
                type: 'line',
                source: 'route',
                layout: {
                    'line-join': 'round',
                    'line-cap': 'round',
                },
                paint: {
                    'line-color': '#3b82f6', // Blue route
                    'line-width': 6,
                    'line-opacity': 0.8
                },
            });
        });

        // Click handler to set destination OR delete hazard OR set start
        map.current.on('click', async (e) => {
            const { selectionMode, setSelectionMode } = useAppStore.getState();
            const { lat, lng } = e.lngLat;

            // 1. Handle Explicit Selection Modes
            if (selectionMode === 'start') {
                setUserLocation({ lat, lng });
                setSelectionMode(null); // Reset mode
                new maplibregl.Popup({ closeButton: false })
                    .setLngLat([lng, lat])
                    .setHTML('<div class="text-black font-bold">Start Location Set</div>')
                    .addTo(map.current!)
                    .remove();
                return;
            }

            if (selectionMode === 'end') {
                setDestination({ lat, lng });
                setSelectionMode(null); // Reset mode
                new maplibregl.Popup({ closeButton: false })
                    .setLngLat([lng, lat])
                    .setHTML('<div class="text-black font-bold">Destination Set</div>')
                    .addTo(map.current!)
                    .remove();
                return;
            }

            // 2. Handle Hazard Deletion (Default interaction if no mode)
            const features = map.current?.queryRenderedFeatures(e.point, { layers: ['hazards-fill'] });

            if (features && features.length > 0) {
                const hazard = features[0];
                console.log('Clicked hazard feature:', hazard);
                // @ts-ignore
                const hazardId = hazard.properties?._id || hazard.id;
                console.log('Extracted Hazard ID:', hazardId);

                if (!hazardId) {
                    console.error('Hazard ID not found in properties:', hazard.properties);
                    alert('Cannot delete: Hazard ID missing');
                    return;
                }

                if (confirm('Do you want to delete this hazard zone?')) {
                    try {
                        console.log(`Attempting to delete hazard with ID: ${hazardId}`);
                        await axios.delete(`http://localhost:3000/api/hazards/${hazardId}`);
                        const response = await axios.get('http://localhost:3000/api/hazards');
                        useAppStore.getState().setHazards(response.data);
                        console.log('Hazard deleted successfully');
                    } catch (error) {
                        console.error('Error deleting hazard:', error);
                        alert('Failed to delete hazard');
                    }
                }
                return;
            }

            // 3. Default Fallback: Set Destination (if nothing else matched)
            // Only if we want to keep this implicit behavior.
            // For now, let's keep it but maybe we should disable it if the user wants explicit buttons?
            // The user said "told you to add the button...".
            // I'll keep it for now as it's standard map app behavior.
            setDestination({ lat, lng });
            new maplibregl.Popup({ closeButton: false })
                .setLngLat([lng, lat])
                .setHTML('<div class="text-black font-bold">Destination Set</div>')
                .addTo(map.current!)
                .remove();
        });

        // Get user location manually on mount to update store (backup to geolocate control)
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    setUserLocation({ lat: latitude, lng: longitude });
                    // Fly to user location
                    map.current?.flyTo({
                        center: [longitude, latitude],
                        zoom: 16
                    });
                },
                (error) => {
                    console.error('Error getting location:', error);
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
        }

    }, []);

    // Update hazards
    useEffect(() => {
        if (!map.current || !map.current.isStyleLoaded()) return;
        const source = map.current.getSource('hazards') as maplibregl.GeoJSONSource;
        if (source) {
            source.setData({
                type: 'FeatureCollection',
                features: hazards.map(h => ({
                    type: 'Feature',
                    geometry: h.geometry,
                    properties: {
                        _id: h._id, // vital for deletion
                        name: h.name,
                        riskLevel: h.riskLevel
                    }
                })) as any,
            });
        }
    }, [hazards]);

    // Update route
    useEffect(() => {
        if (!map.current || !map.current.isStyleLoaded() || !route) return;
        const source = map.current.getSource('route') as maplibregl.GeoJSONSource;
        if (source) {
            const coordinates = route.map((step) => [step.lon, step.lat]);
            source.setData({
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        properties: {},
                        geometry: {
                            type: 'LineString',
                            coordinates: coordinates,
                        },
                    },
                ],
            });

            // Fit bounds to route
            if (coordinates.length > 0) {
                const bounds = new maplibregl.LngLatBounds();
                coordinates.forEach(coord => bounds.extend(coord as [number, number]));
                map.current.fitBounds(bounds, { padding: 100 });
            }
        }
    }, [route]);

    // Update markers
    useEffect(() => {
        if (!map.current) return;

        // Start Marker (Green)
        if (userLocation) {
            if (!startMarker.current) {
                const el = document.createElement('div');
                el.className = 'w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg pulse-animation';
                startMarker.current = new maplibregl.Marker({ element: el })
                    .setLngLat([userLocation.lng, userLocation.lat])
                    .addTo(map.current);
            } else {
                startMarker.current.setLngLat([userLocation.lng, userLocation.lat]);
            }

            // Auto-zoom to user location
            map.current.flyTo({
                center: [userLocation.lng, userLocation.lat],
                zoom: 15,
                essential: true
            });
        }

        // End Marker (Red)
        if (destination) {
            if (!endMarker.current) {
                const el = document.createElement('div');
                el.className = 'w-6 h-6 bg-red-500 rounded-full border-2 border-white shadow-lg bounce-animation';
                endMarker.current = new maplibregl.Marker({ element: el })
                    .setLngLat([destination.lng, destination.lat])
                    .addTo(map.current);
            } else {
                endMarker.current.setLngLat([destination.lng, destination.lat]);
            }
        }
    }, [userLocation, destination]);

    return <div ref={mapContainer} className="w-full h-full absolute inset-0 bg-gray-900" />;
};
