import { create } from 'zustand';

interface Location {
    lat: number;
    lng: number;
}

interface RouteStep {
    lat: number;
    lon: number;
}

interface AppState {
    userLocation: Location | null;
    destination: Location | null;
    route: RouteStep[] | null;
    hazards: any[];
    shelters: any[];
    isOffline: boolean;
    setUserLocation: (loc: Location) => void;
    setDestination: (loc: Location) => void;
    setRoute: (route: RouteStep[]) => void;
    setHazards: (hazards: any[]) => void;
    setShelters: (shelters: any[]) => void;
    setOffline: (status: boolean) => void;
    user: { username: string; role: string } | null;
    showAuthModal: boolean;
    selectionMode: 'start' | 'end' | null;
    setUser: (user: { username: string; role: string } | null) => void;
    setShowAuthModal: (show: boolean) => void;
    setSelectionMode: (mode: 'start' | 'end' | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
    userLocation: null,
    destination: null,
    route: null,
    hazards: [],
    shelters: [],
    isOffline: false,
    user: null,
    showAuthModal: false,
    selectionMode: null,
    setUserLocation: (loc) => set({ userLocation: loc }),
    setDestination: (loc) => set({ destination: loc }),
    setRoute: (route) => set({ route }),
    setHazards: (hazards) => set({ hazards }),
    setShelters: (shelters) => set({ shelters }),
    setOffline: (status) => set({ isOffline: status }),
    setUser: (user) => set({ user }),
    setShowAuthModal: (show) => set({ showAuthModal: show }),
    setSelectionMode: (mode) => set({ selectionMode: mode }),
}));
