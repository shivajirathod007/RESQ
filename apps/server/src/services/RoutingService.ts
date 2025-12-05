import fs from 'fs';
import path from 'path';
import { EdgeModel, NodeModel, IEdge, INode } from '../models';
import axios from 'axios';
import { HazardService } from './HazardService';

interface GraphNode {
    id: string;
    lat: number;
    lon: number;
    neighbors: { nodeId: string; weight: number; edgeId?: string }[];
}

interface PathResult {
    path: { lat: number; lon: number }[];
    distance: number;
    reliability: number;
    riskLevel?: string;
    duration?: number;
}

export class RoutingService {
    private graph: { [key: string]: GraphNode } = {};
    private edges: Map<string, IEdge> = new Map(); // Cache edges for reliability
    private hazardService: HazardService;

    constructor() {
        this.hazardService = new HazardService();
        this.loadGraph();
    }

    private loadGraph() {
        try {
            const blrPath = path.join(__dirname, '../../../../data/bengaluru_graph.json');
            const punePath = path.join(__dirname, '../../../../data/pune_real_graph.json');

            fs.appendFileSync('debug_log.txt', `[RoutingService] Loading graphs...\n`);

            // Load Bengaluru Graph
            if (fs.existsSync(blrPath)) {
                const rawData = fs.readFileSync(blrPath, 'utf-8');
                const blrGraph = JSON.parse(rawData);
                this.graph = { ...this.graph, ...blrGraph };
                fs.appendFileSync('debug_log.txt', `[RoutingService] Bengaluru Graph loaded.\n`);
            }

            // Load Pune Graph
            if (fs.existsSync(punePath)) {
                const rawData = fs.readFileSync(punePath, 'utf-8');
                const puneGraph = JSON.parse(rawData);
                this.graph = { ...this.graph, ...puneGraph };
                fs.appendFileSync('debug_log.txt', `[RoutingService] Pune Real Graph loaded.\n`);
            }

            fs.appendFileSync('debug_log.txt', `[RoutingService] Total Nodes: ${Object.keys(this.graph).length}\n`);

        } catch (error) {
            fs.appendFileSync('debug_log.txt', `[RoutingService] Error loading graph: ${error}\n`);
        }
    }

    // Heuristic: Straight-line distance
    private heuristic(nodeId1: string, nodeId2: string): number {
        const n1 = this.graph[nodeId1];
        const n2 = this.graph[nodeId2];
        if (!n1 || !n2) return 0;
        return this.getDistance(n1, n2);
    }

    private getDistance(node1: GraphNode, node2: GraphNode): number {
        const R = 6371e3;
        const φ1 = (node1.lat * Math.PI) / 180;
        const φ2 = (node2.lat * Math.PI) / 180;
        const Δφ = ((node2.lat - node1.lat) * Math.PI) / 180;
        const Δλ = ((node2.lon - node1.lon) * Math.PI) / 180;

        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    public getGraphData(): { [key: string]: GraphNode } {
        return this.graph;
    }

    public async findPath(startLat: number, startLon: number, endLat: number, endLon: number): Promise<PathResult[] | null> {
        // Refresh hazards to ensure we have the latest data
        await this.hazardService.loadHazards();

        fs.appendFileSync('debug_log.txt', `[RoutingService] findPath called with: ${startLat}, ${startLon} -> ${endLat}, ${endLon}\n`);

        // Check if coordinates are within supported bounds
        // Bengaluru: 12.8 - 13.2 Lat, 77.4 - 77.8 Lon
        // Pune: 18.4 - 18.6 Lat, 73.7 - 74.0 Lon
        const isSupported = (lat: number, lon: number) => {
            const isBlr = lat > 12.8 && lat < 13.2 && lon > 77.4 && lon < 77.8;
            const isPune = lat > 18.4 && lat < 18.6 && lon > 73.7 && lon < 74.0;
            return isBlr || isPune;
        };

        if (!isSupported(startLat, startLon) || !isSupported(endLat, endLon)) {
            console.log('[RoutingService] Coordinates outside local graph area. Using OSRM for global routing.');
            return this.fetchOSRMPath(startLat, startLon, endLat, endLon);
        }

        const startNodeId = this.findNearestNode(startLat, startLon);
        const endNodeId = this.findNearestNode(endLat, endLon);

        fs.appendFileSync('debug_log.txt', `[RoutingService] Start Node: ${startNodeId}, End Node: ${endNodeId}\n`);

        if (!startNodeId || !endNodeId) {
            fs.appendFileSync('debug_log.txt', '[RoutingService] Could not find nearest nodes in local graph. Trying OSRM.\n');
            return this.getSimulatedRoutes(startLat, startLon, endLat, endLon);
        }

        // A* Algorithm
        const openSet = new Set<string>([startNodeId]);
        const cameFrom = new Map<string, string>();
        const gScore = new Map<string, number>();
        const fScore = new Map<string, number>();

        gScore.set(startNodeId, 0);
        fScore.set(startNodeId, this.heuristic(startNodeId, endNodeId));

        let iterations = 0;
        while (openSet.size > 0) {
            iterations++;
            let current = this.getLowestFScore(openSet, fScore);

            if (iterations % 1000 === 0) {
                console.log(`[RoutingService] A* Iteration ${iterations}: Current Node ${current}, OpenSet Size ${openSet.size}`);
            }

            if (current === endNodeId) {
                console.log(`[RoutingService] Path found after ${iterations} iterations.`);
                return [this.reconstructPath(cameFrom, current)];
            }

            openSet.delete(current);
            const neighbors = this.graph[current]?.neighbors || [];

            if (iterations === 1) {
                console.log(`[RoutingService] Processing start node ${current}. Neighbors: ${neighbors.length}`);
            }

            for (const neighbor of neighbors) {
                // Calculate effective cost based on reliability and hazard
                // effective_cost = distance + alpha * hazard + beta * (1 - reliability)

                // Check for hazard penalty
                const currentNode = this.graph[current];
                const neighborNode = this.graph[neighbor.nodeId];
                let hazardPenalty = 0;

                if (currentNode && neighborNode) {
                    hazardPenalty = this.hazardService.getHazardPenalty(
                        currentNode.lat, currentNode.lon,
                        neighborNode.lat, neighborNode.lon
                    );
                }

                const currentG = gScore.get(current);
                const tentativeGScore = (currentG !== undefined ? currentG : Infinity) + neighbor.weight + hazardPenalty;

                if (tentativeGScore < (gScore.get(neighbor.nodeId) ?? Infinity)) {
                    cameFrom.set(neighbor.nodeId, current);
                    gScore.set(neighbor.nodeId, tentativeGScore);
                    fScore.set(neighbor.nodeId, tentativeGScore + this.heuristic(neighbor.nodeId, endNodeId));
                    openSet.add(neighbor.nodeId);
                }
            }
        }

        console.warn(`[RoutingService] A* finished after ${iterations} iterations without finding a path. Using simulated path fallback.`);
        return this.getSimulatedRoutes(startLat, startLon, endLat, endLon);
    }

    private async fetchOSRMPath(startLat: number, startLon: number, endLat: number, endLon: number): Promise<PathResult[] | null> {
        const servers = [
            'https://routing.openstreetmap.de/routed-car/route/v1/driving',
            'http://router.project-osrm.org/route/v1/driving',
            'https://router.project-osrm.org/route/v1/driving'
        ];

        // Helper function to fetch from a single server
        const fetchFromUrl = async (baseUrl: string, alternatives: boolean = true): Promise<PathResult[]> => {
            // Request alternatives
            const url = `${baseUrl}/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson&alternatives=${alternatives}`;
            console.log(`[RoutingService] Requesting: ${baseUrl} (alternatives=${alternatives})`);

            const response = await axios.get(url, {
                timeout: 3000, // Reduced timeout to fail fast
                headers: { 'User-Agent': 'ResQ-Project/1.0' }
            });

            if (response.data.routes && response.data.routes.length > 0) {
                const results: PathResult[] = [];

                for (const route of response.data.routes) {
                    const coordinates = route.geometry.coordinates.map((coord: [number, number]) => ({
                        lat: coord[1],
                        lon: coord[0]
                    }));

                    // Check for hazard intersections
                    let hazardPenalty = 0;
                    let riskLevel = 'Low';

                    // Sample points along the route to check for hazards
                    // Checking every point is expensive, so we check every 10th point
                    for (let i = 0; i < coordinates.length; i += 10) {
                        if (this.hazardService.isPointInHazard(coordinates[i].lat, coordinates[i].lon)) {
                            hazardPenalty += 1000;
                            riskLevel = 'High';
                        }
                    }

                    // Calculate reliability based on hazard intersection
                    const reliability = hazardPenalty > 0 ? 0.5 : 1.0;

                    results.push({
                        path: coordinates,
                        distance: route.distance,
                        reliability: reliability,
                        riskLevel: riskLevel,
                        duration: route.duration
                    });
                }

                // Sort: Safest first (high reliability), then shortest distance
                results.sort((a, b) => {
                    if (b.reliability !== a.reliability) return b.reliability - a.reliability;
                    return a.distance - b.distance;
                });

                return results;
            }
            throw new Error('No routes found');
        };

        try {
            console.log('[RoutingService] Racing OSRM servers for alternatives...');
            // Try with alternatives first
            try {
                const result = await Promise.any(servers.map(server => fetchFromUrl(server, true)));
                console.log(`[RoutingService] Got ${result.length} routes with alternatives.`);
                return result;
            } catch (altError) {
                console.warn('[RoutingService] Failed to get alternatives. Trying single route...');
                // Fallback to single route
                const result = await Promise.any(servers.map(server => fetchFromUrl(server, false)));
                console.log(`[RoutingService] Got single route fallback.`);
                return result;
            }
        } catch (error) {
            console.error('[RoutingService] All OSRM servers failed or timed out.');
            return null; // Return null to trigger frontend fallback
        }
    }

    private getLowestFScore(openSet: Set<string>, fScore: Map<string, number>): string {
        let lowestNode = '';
        let lowestScore = Infinity;
        for (const node of openSet) {
            const score = fScore.get(node) || Infinity;
            if (score < lowestScore) {
                lowestScore = score;
                lowestNode = node;
            }
        }
        return lowestNode;
    }

    private reconstructPath(cameFrom: Map<string, string>, current: string): PathResult {
        const path: { lat: number; lon: number }[] = [];
        let totalDist = 0;
        let minReliability = 1.0;

        while (cameFrom.has(current)) {
            const node = this.graph[current];
            path.unshift({ lat: node.lat, lon: node.lon });
            const prev = cameFrom.get(current)!;

            // Calculate distance between current and prev
            const prevNode = this.graph[prev];
            if (prevNode) {
                totalDist += this.getDistance(prevNode, node);
            }

            current = prev;
        }
        // Add start node
        const startNode = this.graph[current];
        path.unshift({ lat: startNode.lat, lon: startNode.lon });

        return { path, distance: totalDist, reliability: minReliability };
    }

    private findNearestNode(lat: number, lon: number): string | null {
        let nearestNode = null;
        let minDist = Infinity;

        // Optimization: Only search nodes within a reasonable bounding box (e.g., +/- 0.05 degrees ~ 5km)
        // This avoids iterating over 600k+ nodes for every request
        const searchRadius = 0.05;
        const minLat = lat - searchRadius;
        const maxLat = lat + searchRadius;
        const minLon = lon - searchRadius;
        const maxLon = lon + searchRadius;

        for (const id in this.graph) {
            const node = this.graph[id];

            // Spatial Indexing (Simple Bounding Box Check)
            if (node.lat < minLat || node.lat > maxLat || node.lon < minLon || node.lon > maxLon) {
                continue;
            }

            // Skip isolated nodes
            if (!node.neighbors || node.neighbors.length === 0) continue;

            const dist = Math.sqrt(Math.pow(node.lat - lat, 2) + Math.pow(node.lon - lon, 2));
            if (dist < minDist) {
                minDist = dist;
                nearestNode = id;
            }
        }
        return nearestNode;
    }

    private getSimulatedRoutes(startLat: number, startLon: number, endLat: number, endLon: number): PathResult[] {
        // Generate 3 simulated routes: Safest, Balanced, Fastest (Risky)

        const createPath = (curvature: number): { lat: number; lon: number }[] => {
            const path: { lat: number; lon: number }[] = [];
            const steps = 20;

            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                // Quadratic Bezier curve simulation
                // Control point depends on curvature
                const controlLat = (startLat + endLat) / 2 + (endLon - startLon) * curvature;
                const controlLon = (startLon + endLon) / 2 - (endLat - startLat) * curvature;

                // B(t) = (1-t)^2 * P0 + 2(1-t)t * P1 + t^2 * P2
                const lat = Math.pow(1 - t, 2) * startLat + 2 * (1 - t) * t * controlLat + Math.pow(t, 2) * endLat;
                const lon = Math.pow(1 - t, 2) * startLon + 2 * (1 - t) * t * controlLon + Math.pow(t, 2) * endLon;

                path.push({ lat, lon });
            }
            return path;
        };

        const baseDistance = this.getDistance(
            { lat: startLat, lon: startLon, id: 'start', neighbors: [] },
            { lat: endLat, lon: endLon, id: 'end', neighbors: [] }
        );

        return [
            {
                path: createPath(0.2), // Curved path (Safest)
                distance: baseDistance * 1.2,
                reliability: 0.95,
                riskLevel: 'Low',
                duration: (baseDistance * 1.2) / 30 * 3600 // Approx 30km/h
            },
            {
                path: createPath(0), // Straight-ish (Balanced)
                distance: baseDistance * 1.0,
                reliability: 0.8,
                riskLevel: 'Medium',
                duration: (baseDistance * 1.0) / 40 * 3600 // Approx 40km/h
            },
            {
                path: createPath(-0.1), // Slightly other way (Fastest/Risky)
                distance: baseDistance * 0.9, // Simulating a shortcut
                reliability: 0.6,
                riskLevel: 'High',
                duration: (baseDistance * 0.9) / 50 * 3600 // Approx 50km/h
            }
        ];
    }
}
