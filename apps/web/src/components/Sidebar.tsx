import React, { useState, useEffect } from 'react';
import { useAppStore } from '../store';
import axios from 'axios';
import { Navigation, AlertTriangle, Activity, Map as MapIcon, User, Crosshair } from 'lucide-react';

export const Sidebar: React.FC = () => {
    const { setRoute, userLocation, destination, setShowAuthModal, user, setUserLocation } = useAppStore();
    const [startLat, setStartLat] = useState('');
    const [startLon, setStartLon] = useState('');
    const [endLat, setEndLat] = useState('');
    const [endLon, setEndLon] = useState('');
    const [loading, setLoading] = useState(false);
    const [stats, setStats] = useState<{ distance: number; reliability: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'route' | 'analytics' | 'simulation'>('route');
    const [disasterType, setDisasterType] = useState('Flood');
    const [simulating, setSimulating] = useState(false);
    const { setHazards } = useAppStore();

    // Auto-fill start location when userLocation is available
    useEffect(() => {
        if (userLocation) {
            setStartLat(userLocation.lat.toFixed(6));
            setStartLon(userLocation.lng.toFixed(6));
        }
    }, [userLocation]);

    // Auto-fill destination when set from map
    useEffect(() => {
        if (destination) {
            setEndLat(destination.lat.toFixed(6));
            setEndLon(destination.lng.toFixed(6));
        }
    }, [destination]);

    // State for route options
    const [routeOptions, setRouteOptions] = useState<any[]>([]);
    const [selectedRouteIndex, setSelectedRouteIndex] = useState<number>(0);

    const handleFindRoute = async () => {
        if (!startLat || !startLon || !endLat || !endLon) {
            setError('Please enter all coordinates');
            return;
        }

        setLoading(true);
        setError(null);
        setRouteOptions([]); // Clear previous options
        try {
            // 1. Try Server Routing first
            const response = await axios.get('http://localhost:3000/api/route', {
                params: {
                    startLat,
                    startLon,
                    endLat,
                    endLon,
                },
                timeout: 10000 // Increased to 10s for local calculation
            });

            // Handle array of routes
            const routes = Array.isArray(response.data) ? response.data : [response.data];

            if (routes.length > 0) {
                setRouteOptions(routes);
                setSelectedRouteIndex(0); // Default to first (Safest)

                const bestRoute = routes[0];
                setRoute(bestRoute.path);
                setStats({
                    distance: bestRoute.distance,
                    reliability: bestRoute.reliability
                });
            } else {
                throw new Error('No route found');
            }
        } catch (err) {
            console.error('Error finding route:', err);
            // Fallback to client-side OSRM if server fails completely
            try {
                console.log('Server failed. Trying client-side OSRM with alternatives...');

                const osrmServers = [
                    'https://routing.openstreetmap.de/routed-car/route/v1/driving',
                    'https://router.project-osrm.org/route/v1/driving'
                ];

                let osrmRes = null;
                for (const server of osrmServers) {
                    try {
                        const url = `${server}/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson&alternatives=true`;
                        osrmRes = await axios.get(url, { timeout: 5000 }); // 5s timeout per server
                        if (osrmRes.data.routes && osrmRes.data.routes.length > 0) break;
                    } catch (e) {
                        console.warn(`Failed to fetch from ${server}`, e);
                    }
                }

                if (osrmRes && osrmRes.data.routes && osrmRes.data.routes.length > 0) {
                    const fallbackRoutes = osrmRes.data.routes.map((route: any) => {
                        const coordinates = route.geometry.coordinates.map((coord: [number, number]) => ({
                            lat: coord[1],
                            lon: coord[0]
                        }));
                        return {
                            path: coordinates,
                            distance: route.distance,
                            reliability: 1.0, // Assume safe if OSRM returns it
                            riskLevel: 'Low',
                            duration: route.duration
                        };
                    });

                    // Sort by duration/distance
                    fallbackRoutes.sort((a: any, b: any) => a.duration - b.duration);

                    setRouteOptions(fallbackRoutes);
                    setSelectedRouteIndex(0);
                    setRoute(fallbackRoutes[0].path);
                    setStats({
                        distance: fallbackRoutes[0].distance,
                        reliability: 1.0
                    });
                    setError(null);
                } else {
                    throw new Error('All OSRM servers failed');
                }
            } catch (clientErr) {
                console.warn('Client-side OSRM failed too:', clientErr);

                // FINAL FALLBACK: Generate simulated routes locally
                // This ensures the user ALWAYS sees options even if internet is down
                console.log('Generating simulated fallback routes...');

                const sLat = parseFloat(startLat);
                const sLon = parseFloat(startLon);
                const eLat = parseFloat(endLat);
                const eLon = parseFloat(endLon);

                const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
                    const R = 6371e3;
                    const φ1 = lat1 * Math.PI / 180;
                    const φ2 = lat2 * Math.PI / 180;
                    const Δφ = (lat2 - lat1) * Math.PI / 180;
                    const Δλ = (lon2 - lon1) * Math.PI / 180;
                    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
                    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                };

                const createPath = (curvature: number) => {
                    const path = [];
                    const steps = 20;
                    for (let i = 0; i <= steps; i++) {
                        const t = i / steps;
                        const controlLat = (sLat + eLat) / 2 + (eLon - sLon) * curvature;
                        const controlLon = (sLon + eLon) / 2 - (eLat - sLat) * curvature;
                        const lat = Math.pow(1 - t, 2) * sLat + 2 * (1 - t) * t * controlLat + Math.pow(t, 2) * eLat;
                        const lon = Math.pow(1 - t, 2) * sLon + 2 * (1 - t) * t * controlLon + Math.pow(t, 2) * eLon;
                        path.push({ lat, lon });
                    }
                    return path;
                };

                const baseDist = getDistance(sLat, sLon, eLat, eLon);

                const simulatedRoutes = [
                    {
                        path: createPath(0.2),
                        distance: baseDist * 1.2,
                        reliability: 0.9,
                        riskLevel: 'Low',
                        duration: (baseDist * 1.2) / 8.33 // 30km/h
                    },
                    {
                        path: createPath(0),
                        distance: baseDist,
                        reliability: 0.7,
                        riskLevel: 'Medium',
                        duration: baseDist / 11.11 // 40km/h
                    },
                    {
                        path: createPath(-0.15),
                        distance: baseDist * 0.9,
                        reliability: 0.5,
                        riskLevel: 'High',
                        duration: (baseDist * 0.9) / 13.88 // 50km/h
                    }
                ];

                setRouteOptions(simulatedRoutes);
                setSelectedRouteIndex(0);
                setRoute(simulatedRoutes[0].path);
                setStats({
                    distance: simulatedRoutes[0].distance,
                    reliability: simulatedRoutes[0].reliability
                });
                setError('Network unavailable. Showing estimated routes.');
            }
        } finally {
            setLoading(false);
        }
    };

    const selectRoute = (index: number) => {
        if (routeOptions[index]) {
            setSelectedRouteIndex(index);
            const route = routeOptions[index];
            setRoute(route.path);
            setStats({
                distance: route.distance,
                reliability: route.reliability
            });
        }
    };

    const handleGenerateDisaster = async () => {
        setSimulating(true);
        try {
            // Use start location as center for disaster generation if available, else default
            const lat = startLat ? parseFloat(startLat) : 12.9716;
            const lon = startLon ? parseFloat(startLon) : 77.5946;

            const response = await axios.post('http://localhost:3000/api/hazards/generate', {
                type: disasterType,
                lat,
                lon
            });
            if (response.data) {
                // Refresh hazards
                const hazardsRes = await axios.get('http://localhost:3000/api/hazards');
                setHazards(hazardsRes.data);
                alert(`Generated ${disasterType} successfully!`);
            }
        } catch (err) {
            console.error('Error generating disaster:', err);
            alert('Failed to generate disaster');
        } finally {
            setSimulating(false);
        }
    };

    const useCurrentLocation = () => {
        if (!navigator.geolocation) {
            setError('Geolocation is not supported by your browser.');
            return;
        }

        setLoading(true);
        setError(null);

        const successHandler = (position: GeolocationPosition) => {
            const { latitude, longitude } = position.coords;
            setStartLat(latitude.toFixed(6));
            setStartLon(longitude.toFixed(6));
            setUserLocation({ lat: latitude, lng: longitude });
            setLoading(false);
        };

        const errorHandler = (error: GeolocationPositionError) => {
            console.error('Error getting location:', error);
            setLoading(false);

            switch (error.code) {
                case error.PERMISSION_DENIED:
                    setError('Location permission denied. Please enable it in your browser settings.');
                    break;
                case error.POSITION_UNAVAILABLE:
                    setError('Location information is unavailable.');
                    break;
                case error.TIMEOUT:
                    // If high accuracy times out, try low accuracy
                    console.log('High accuracy timed out, trying low accuracy...');

                    setLoading(true);
                    navigator.geolocation.getCurrentPosition(
                        (position) => {
                            successHandler(position);
                            setError(null);
                        },
                        () => {
                            setLoading(false);
                            // If fallback also fails, but we have a location from the map, use it
                            if (userLocation) {
                                console.log('Fallback failed, using existing store location');
                                setStartLat(userLocation.lat.toFixed(6));
                                setStartLon(userLocation.lng.toFixed(6));
                                setError(null);
                            } else {
                                setError('Could not get location. Please check permissions and try again.');
                            }
                        },
                        { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 }
                    );
                    break;
                default:
                    setError('An unknown error occurred getting location.');
            }
        };

        navigator.geolocation.getCurrentPosition(
            successHandler,
            errorHandler,
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    };

    return (
        <div className="absolute top-4 left-4 z-20 w-96 bg-white/90 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-white/20 transition-all duration-300">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <MapIcon size={100} />
                </div>
                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <div className="p-2 bg-white/20 rounded-lg backdrop-blur-sm">
                                <MapIcon size={24} />
                            </div>
                            <h1 className="text-2xl font-bold tracking-tight">ResQ-Graph</h1>
                        </div>
                        <button
                            onClick={() => setShowAuthModal(true)}
                            className="p-2 hover:bg-white/10 rounded-full transition-colors"
                            title={user ? `Logged in as ${user.username}` : "Login"}
                        >
                            <User size={20} className={user ? "text-green-400" : ""} />
                        </button>
                    </div>
                    <p className="text-blue-100 text-sm font-medium">Advanced Flood-Aware Routing</p>
                </div>

                {/* Tabs */}
                <div className="flex mt-6 bg-black/20 rounded-lg p-1 backdrop-blur-sm">
                    <button
                        onClick={() => setActiveTab('route')}
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'route' ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-100 hover:bg-white/10'}`}
                    >
                        Route
                    </button>
                    <button
                        onClick={() => setActiveTab('analytics')}
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'analytics' ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-100 hover:bg-white/10'}`}
                    >
                        Analytics
                    </button>
                    <button
                        onClick={() => setActiveTab('simulation')}
                        className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'simulation' ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-100 hover:bg-white/10'}`}
                    >
                        Simulate
                    </button>
                </div>
            </div>


            {/* Content */}
            <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
                {activeTab === 'route' ? (
                    <div className="space-y-6">
                        {/* Start Location */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Start Location</label>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => useAppStore.getState().setSelectionMode('start')}
                                        className={`text-xs font-medium flex items-center gap-1 ${useAppStore.getState().selectionMode === 'start' ? 'text-green-600 animate-pulse' : 'text-blue-600 hover:text-blue-700'}`}
                                    >
                                        <MapIcon size={12} />
                                        {useAppStore.getState().selectionMode === 'start' ? 'Click on Map' : 'Set on Map'}
                                    </button>
                                    <button
                                        onClick={useCurrentLocation}
                                        className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
                                    >
                                        {loading ? (
                                            <div className="w-3 h-3 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
                                        ) : (
                                            <Crosshair size={12} />
                                        )}
                                        {loading ? 'Locating...' : 'Use Current'}
                                    </button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={startLat}
                                        onChange={(e) => setStartLat(e.target.value)}
                                        placeholder="Lat"
                                        className={`w-full pl-3 pr-3 py-2 bg-gray-50 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${useAppStore.getState().selectionMode === 'start' ? 'border-green-500 ring-green-500/20' : 'border-gray-200 focus:ring-blue-500'}`}
                                    />
                                </div>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={startLon}
                                        onChange={(e) => setStartLon(e.target.value)}
                                        placeholder="Lon"
                                        className={`w-full pl-3 pr-3 py-2 bg-gray-50 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${useAppStore.getState().selectionMode === 'start' ? 'border-green-500 ring-green-500/20' : 'border-gray-200 focus:ring-blue-500'}`}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Destination */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Destination</label>
                                <button
                                    onClick={() => useAppStore.getState().setSelectionMode('end')}
                                    className={`text-xs font-medium flex items-center gap-1 ${useAppStore.getState().selectionMode === 'end' ? 'text-red-600 animate-pulse' : 'text-blue-600 hover:text-blue-700'}`}
                                >
                                    <MapIcon size={12} />
                                    {useAppStore.getState().selectionMode === 'end' ? 'Click on Map' : 'Set on Map'}
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={endLat}
                                        onChange={(e) => setEndLat(e.target.value)}
                                        placeholder="Lat"
                                        className={`w-full pl-3 pr-3 py-2 bg-gray-50 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${useAppStore.getState().selectionMode === 'end' ? 'border-red-500 ring-red-500/20' : 'border-gray-200 focus:ring-blue-500'}`}
                                    />
                                </div>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={endLon}
                                        onChange={(e) => setEndLon(e.target.value)}
                                        placeholder="Lon"
                                        className={`w-full pl-3 pr-3 py-2 bg-gray-50 border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all ${useAppStore.getState().selectionMode === 'end' ? 'border-red-500 ring-red-500/20' : 'border-gray-200 focus:ring-blue-500'}`}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Find Route Button */}
                        <button
                            onClick={handleFindRoute}
                            disabled={loading}
                            className={`w-full py-3 px-4 rounded-xl text-white font-semibold shadow-lg transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-blue-500/30'}`}
                        >
                            {loading ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Calculating...
                                </>
                            ) : (
                                <>
                                    <Navigation size={18} />
                                    Find Safe Route
                                </>
                            )}
                        </button>

                        {/* Error Message */}
                        {error && (
                            <div className="p-3 bg-red-50 border border-red-100 rounded-lg flex items-start gap-2 text-red-600 text-sm animate-fade-in">
                                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                <p>{error}</p>
                            </div>
                        )}

                        {/* Route Options Selection */}
                        {routeOptions.length > 0 && (
                            <div className="space-y-2 animate-fade-in">
                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Select Route</label>
                                <div className="grid gap-2">
                                    {routeOptions.map((option, idx) => {
                                        // Determine label based on index or properties
                                        let label = 'Alternative';
                                        let colorClass = 'bg-gray-100 text-gray-600';

                                        if (idx === 0) {
                                            label = 'Safest';
                                            colorClass = 'bg-green-100 text-green-700';
                                        } else if (idx === 1) {
                                            label = 'Balanced';
                                            colorClass = 'bg-blue-100 text-blue-700';
                                        } else if (idx === 2) {
                                            label = 'Fastest (Risky)';
                                            colorClass = 'bg-orange-100 text-orange-700';
                                        }

                                        return (
                                            <button
                                                key={idx}
                                                onClick={() => selectRoute(idx)}
                                                className={`p-3 rounded-xl border text-left transition-all ${idx === selectedRouteIndex ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-500/20' : 'bg-white border-gray-100 hover:bg-gray-50'}`}
                                            >
                                                <div className="flex items-center justify-between mb-1">
                                                    <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${colorClass}`}>
                                                        {label}
                                                    </span>
                                                    <span className="text-xs font-medium text-gray-500">{(option.distance / 1000).toFixed(1)} km</span>
                                                </div>
                                                <div className="flex items-center justify-between mt-2">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-2 h-2 rounded-full ${option.riskLevel === 'Low' ? 'bg-green-500' : option.riskLevel === 'Medium' ? 'bg-yellow-500' : 'bg-red-500'}`} />
                                                        <span className="text-sm font-semibold text-gray-700">
                                                            {option.riskLevel || (option.reliability > 0.8 ? 'Low Risk' : 'High Risk')}
                                                        </span>
                                                    </div>
                                                    {option.duration && (
                                                        <span className="text-xs text-gray-400">
                                                            {~~(option.duration / 60)} min
                                                        </span>
                                                    )}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Stats */}
                        {stats && (
                            <div className="grid grid-cols-2 gap-4 animate-fade-in">
                                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-2 text-gray-500 mb-1">
                                        <Activity size={16} />
                                        <span className="text-xs font-medium uppercase">Distance</span>
                                    </div>
                                    <p className="text-lg font-bold text-gray-900">{(stats.distance / 1000).toFixed(2)} km</p>
                                </div>
                                <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-2 text-gray-500 mb-1">
                                        <AlertTriangle size={16} />
                                        <span className="text-xs font-medium uppercase">Reliability</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className={`w-2 h-2 rounded-full ${stats.reliability > 0.8 ? 'bg-green-500' : stats.reliability > 0.5 ? 'bg-yellow-500' : 'bg-red-500'}`} />
                                        <p className="text-lg font-bold text-gray-900">{(stats.reliability * 100).toFixed(0)}%</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ) : activeTab === 'analytics' ? (
                    <div className="space-y-6 text-center py-10">
                        <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Activity size={32} className="text-blue-500" />
                        </div>
                        <h3 className="text-lg font-semibold text-gray-900">Analytics Dashboard</h3>
                        <p className="text-gray-500 text-sm">Real-time flood data analysis and historical trends coming soon.</p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Disaster Type</label>
                            <div className="grid grid-cols-2 gap-3">
                                {['Flood', 'Landslide', 'Fire', 'Earthquake'].map((type) => (
                                    <button
                                        key={type}
                                        onClick={() => setDisasterType(type)}
                                        className={`py-2 px-3 rounded-lg text-sm font-medium transition-all ${disasterType === type ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-gray-50 text-gray-600 border border-transparent hover:bg-gray-100'}`}
                                    >
                                        {type}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <button
                            onClick={handleGenerateDisaster}
                            disabled={simulating}
                            className={`w-full py-3 px-4 rounded-xl text-white font-semibold shadow-lg transition-all transform hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 ${simulating ? 'bg-gray-400 cursor-not-allowed' : 'bg-gradient-to-r from-red-600 to-orange-600 hover:shadow-red-500/30'}`}
                        >
                            {simulating ? (
                                <>
                                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    Simulating...
                                </>
                            ) : (
                                <>
                                    <AlertTriangle size={18} />
                                    Generate Disaster
                                </>
                            )}
                        </button>

                        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl">
                            <h4 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                                <Activity size={16} />
                                Simulation Mode
                            </h4>
                            <p className="text-sm text-blue-700 leading-relaxed">
                                Generate simulated disasters to test the routing engine's response. The system will automatically detect these hazards and reroute.
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
