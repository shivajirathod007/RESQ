import { HazardModel, IHazard } from '../models';
import * as turf from '@turf/turf';

export class HazardService {
    private hazards: IHazard[] = [];

    constructor() {
        this.loadHazards();
    }

    public async loadHazards() {
        try {
            this.hazards = await HazardModel.find({});
            console.log(`Loaded ${this.hazards.length} hazards.`);
        } catch (error) {
            console.error('Error loading hazards:', error);
        }
    }

    public async addHazard(hazardData: Partial<IHazard>) {
        const hazard = new HazardModel(hazardData);
        await hazard.save();
        this.hazards.push(hazard);
        return hazard;
    }

    public isPointInHazard(lat: number, lon: number): boolean {
        const point = turf.point([lon, lat]);
        for (const hazard of this.hazards) {
            if (hazard.geometry.type === 'Polygon') {
                const polygon = turf.polygon(hazard.geometry.coordinates);
                if (turf.booleanPointInPolygon(point, polygon)) {
                    return true;
                }
            }
        }
        return false;
    }

    public async generateRandomHazard(type: string = 'Flood', centerLat: number = 12.9716, centerLon: number = 77.5946) {
        // Use provided center or default to Bengaluru
        // Random offset within ~5km
        const offset = 0.05;
        const lat = centerLat + (Math.random() - 0.5) * offset;
        const lon = centerLon + (Math.random() - 0.5) * offset;

        // Create a random polygon around the center
        const radius = 0.005; // approx 500m
        const points = [];
        for (let i = 0; i < 3; i++) {
            const angle = (i * 2 * Math.PI) / 3;
            const pLat = lat + radius * Math.sin(angle);
            const pLon = lon + radius * Math.cos(angle);
            points.push([pLon, pLat]);
        }
        points.push(points[0]); // Close loop

        const hazardData = {
            name: `${type} Zone - ${new Date().toLocaleTimeString()}`,
            riskLevel: 'HIGH' as const,
            geometry: {
                type: 'Polygon',
                coordinates: [points]
            }
        };

        return this.addHazard(hazardData);
    }

    public getHazardPenalty(lat1: number, lon1: number, lat2: number, lon2: number): number {
        // Check if edge intersects or is inside hazard
        // Simplified: check midpoint
        const midLat = (lat1 + lat2) / 2;
        const midLon = (lon1 + lon2) / 2;
        if (this.isPointInHazard(midLat, midLon)) {
            return 10000; // High penalty for hazards
        }
        return 0;
    }
    public async deleteHazard(id: string): Promise<boolean> {
        try {
            const result = await HazardModel.findByIdAndDelete(id);
            if (result) {
                // Refresh local cache
                await this.loadHazards();
                return true;
            }
            return false;
        } catch (error) {
            console.error('Error deleting hazard:', error);
            throw error;
        }
    }
}
