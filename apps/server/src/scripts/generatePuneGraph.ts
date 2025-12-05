import fs from 'fs';
import path from 'path';

interface GraphNode {
    id: string;
    lat: number;
    lon: number;
    neighbors: { nodeId: string; weight: number; edgeId?: string }[];
}

const generatePuneGraph = () => {
    const graph: { [key: string]: GraphNode } = {};

    // Pune Bounds (approximate for user's area)
    const minLat = 18.40;
    const maxLat = 18.60;
    const minLon = 73.75;
    const maxLon = 74.00;

    // Grid step (approx 200m)
    const step = 0.002;

    console.log('Generating nodes...');

    // 1. Generate Nodes
    for (let lat = minLat; lat <= maxLat; lat += step) {
        for (let lon = minLon; lon <= maxLon; lon += step) {
            const id = `${lat.toFixed(6)},${lon.toFixed(6)}`;
            graph[id] = {
                id,
                lat,
                lon,
                neighbors: []
            };
        }
    }

    const nodes = Object.values(graph);
    console.log(`Generated ${nodes.length} nodes. Connecting neighbors...`);

    // 2. Connect Neighbors (Grid topology)
    // Connect to North, South, East, West
    const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371e3;
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };

    nodes.forEach(node => {
        // Find potential neighbors in grid
        const candidates = [
            { lat: node.lat + step, lon: node.lon }, // North
            { lat: node.lat - step, lon: node.lon }, // South
            { lat: node.lat, lon: node.lon + step }, // East
            { lat: node.lat, lon: node.lon - step }, // West
            // Diagonals for more realistic movement
            { lat: node.lat + step, lon: node.lon + step },
            { lat: node.lat + step, lon: node.lon - step },
            { lat: node.lat - step, lon: node.lon + step },
            { lat: node.lat - step, lon: node.lon - step },
        ];

        candidates.forEach(cand => {
            const neighborId = `${cand.lat.toFixed(6)},${cand.lon.toFixed(6)}`;
            if (graph[neighborId]) {
                const dist = getDistance(node.lat, node.lon, cand.lat, cand.lon);
                // Add some randomness to weight to simulate traffic/road conditions
                const weight = dist * (1 + Math.random() * 0.5);

                node.neighbors.push({
                    nodeId: neighborId,
                    weight: weight
                });
            }
        });
    });

    // 3. Save to file
    const outputPath = path.join(__dirname, '../../../../data/pune_graph.json');
    fs.writeFileSync(outputPath, JSON.stringify(graph, null, 2));
    console.log(`Graph saved to ${outputPath}`);
};

generatePuneGraph();
