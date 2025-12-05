import axios from 'axios';
import fs from 'fs';
import path from 'path';

interface GraphNode {
    id: string;
    lat: number;
    lon: number;
    neighbors: { nodeId: string; weight: number; edgeId?: string }[];
}

const fetchPuneRoads = async () => {
    // Define Bounding Box for Pune (Kondhwa/Bibwewadi area based on logs)
    // 18.453039, 73.876136
    const minLat = 18.42;
    const maxLat = 18.50;
    const minLon = 73.80;
    const maxLon = 73.95;

    const query = `
        [out:json];
        way["highway"](${minLat},${minLon},${maxLat},${maxLon});
        (._;>;);
        out body;
    `;

    console.log('Fetching road data from Overpass API...');
    const url = 'https://overpass-api.de/api/interpreter';

    try {
        const response = await axios.post(url, `data=${encodeURIComponent(query)}`, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            timeout: 60000 // 60s timeout for large data
        });

        const data = response.data;
        console.log(`Received ${data.elements.length} elements.`);

        const nodes: { [key: string]: { lat: number, lon: number } } = {};
        const graph: { [key: string]: GraphNode } = {};

        // 1. Parse Nodes
        data.elements.forEach((el: any) => {
            if (el.type === 'node') {
                nodes[el.id] = { lat: el.lat, lon: el.lon };
                // Initialize graph node
                graph[el.id] = {
                    id: el.id.toString(),
                    lat: el.lat,
                    lon: el.lon,
                    neighbors: []
                };
            }
        });

        // 2. Parse Ways and Build Edges
        let edgeCount = 0;
        data.elements.forEach((el: any) => {
            if (el.type === 'way' && el.nodes && el.nodes.length > 1) {
                for (let i = 0; i < el.nodes.length - 1; i++) {
                    const n1Id = el.nodes[i].toString();
                    const n2Id = el.nodes[i + 1].toString();

                    if (graph[n1Id] && graph[n2Id]) {
                        const n1 = graph[n1Id];
                        const n2 = graph[n2Id];

                        const dist = getDistance(n1.lat, n1.lon, n2.lat, n2.lon);

                        // Add edge n1 -> n2
                        graph[n1Id].neighbors.push({ nodeId: n2Id, weight: dist });

                        // Add edge n2 -> n1 (assuming two-way for simplicity unless oneway tag exists)
                        // For disaster routing, we might ignore one-ways or handle them later
                        graph[n2Id].neighbors.push({ nodeId: n1Id, weight: dist });

                        edgeCount++;
                    }
                }
            }
        });

        console.log(`Built graph with ${Object.keys(graph).length} nodes and ${edgeCount} edges.`);

        // 3. Save to file
        const outputPath = path.join(__dirname, '../../../../data/pune_real_graph.json');
        fs.writeFileSync(outputPath, JSON.stringify(graph, null, 2));
        console.log(`Real road graph saved to ${outputPath}`);

    } catch (error) {
        console.error('Error fetching data:', error);
    }
};

const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3;
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

fetchPuneRoads();
